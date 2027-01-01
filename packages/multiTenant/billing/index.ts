import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { openDatabase } from "@toonforge/multi-tenant-db";
import type { AdminDatabase, BillingRecord, ListRechargeOrderOptions, RechargeOrderRecord, WalletRecord } from "@toonforge/multi-tenant-db";
import { calculateModelPrice } from "@toonforge/multi-tenant-models";
import { modelPriceSchema, modelRouteSchema } from "@toonforge/multi-tenant-models/config";
import type { ModelRoute } from "@toonforge/multi-tenant-models/config";
import { billingCreditSchema, billingCurrencySchema, billingUsageSchema, rechargeCreateSchema, rechargeOrderListSchema } from "./config";
import type { BillingChargeReceipt, BillingCredit, BillingCurrency, BillingReleaseMetadata, BillingSettlement, BillingSnapshot, BillingUsage, RechargeOrder, RechargeOrderPage, RechargePayType } from "./config";

export { billingCreditSchema, billingCurrencySchema, billingUsageSchema, rechargeAmountSchema, rechargeApproveSchema, rechargeCancelSchema, rechargeCreateSchema, rechargeOrderListSchema, rechargeOrderStatusSchema, rechargePayTypeSchema, rechargePresetAmounts, rechargeReviewSchema, rechargeSubmitProofSchema } from "./config";
export type { BillingChargeReceipt, BillingCredit, BillingCurrency, BillingReleaseMetadata, BillingSettlement, BillingSnapshot, BillingTransaction, BillingUsage, BillingWallet, RechargeOrder, RechargeOrderListOptions, RechargeOrderPage, RechargeOrderStatus, RechargePayType } from "./config";

const safeMicrosSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const timeSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const walletSchema = z.object({
  userId: z.uuid(), currency: billingCurrencySchema, balanceMicros: safeMicrosSchema, reservedMicros: safeMicrosSchema,
}).refine(wallet => wallet.reservedMicros <= wallet.balanceMicros);
const recordSchema = z.object({
  requestId: z.uuid(), userId: z.uuid(), currency: billingCurrencySchema,
  kind: z.enum(["credit", "model"]), status: z.enum(["reserved", "settled", "released"]),
  requestHash: z.string().regex(/^[a-f0-9]{64}$/), reservedMicros: safeMicrosSchema, amountMicros: safeMicrosSchema,
  details: z.record(z.string(), z.unknown()), usage: z.record(z.string(), z.unknown()).nullable(),
  createdAt: timeSchema, updatedAt: timeSchema,
}).refine(record => record.kind === "credit"
  ? record.status === "settled" && record.reservedMicros === 0 && record.amountMicros > 0
  : record.status === "settled" ? record.amountMicros <= record.reservedMicros : record.amountMicros === 0);
const chargeDetailsSchema = z.strictObject({
  routeId: z.uuid(), label: z.string().trim().min(1).max(128), type: z.enum(["text", "image", "video", "audio"]),
  revision: z.number().int().min(1).max(2147483647), salePrice: modelPriceSchema, costPrice: modelPriceSchema.nullable(),
});
const reserveSchema = z.strictObject({
  userId: z.uuid(), requestId: z.uuid(), requestHash: z.string().regex(/^[a-f0-9]{64}$/),
  route: modelRouteSchema, revision: z.number().int().min(1).max(2147483647), maximumUsage: billingUsageSchema,
  recoverExisting: z.boolean().optional(),
});
const releaseMetadataSchema = z.strictObject({
  actorId: z.string().trim().min(1).max(64),
  reason: z.string().trim().min(1).max(256),
});

function fail(message: string, status: number): never { throw Object.assign(new Error(message), { status }); }

function micros(value: string) {
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(value)) fail("计费金额无效", 400);
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole!) * 1000000n + BigInt(fraction.padEnd(6, "0"));
}

function safeMicros(value: bigint) {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) fail("计费金额超出可处理范围", 400);
  return Number(value);
}

function amount(value: number | bigint) {
  const units = typeof value === "bigint" ? value : BigInt(value);
  const fraction = (units % 1000000n).toString().padStart(6, "0").replace(/0+$/, "");
  return fraction ? `${units / 1000000n}.${fraction}` : (units / 1000000n).toString();
}

function storedRecord(record: BillingRecord) {
  const parsed = recordSchema.safeParse(record);
  if (!parsed.success) fail("计费记录无效，请联系管理员", 503);
  return parsed.data;
}

function storedWallet(wallet: WalletRecord) {
  const parsed = walletSchema.safeParse(wallet);
  if (!parsed.success) fail("余额记录无效，请联系管理员", 503);
  return parsed.data;
}

function settlement(record: BillingRecord): BillingSettlement {
  if (record.status === "reserved") fail("计费记录尚未结算", 409);
  return { amount: amount(record.amountMicros), currency: record.currency, capped: record.usage?.capped === true, status: record.status };
}

const orderCodeAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function createOrderCode() {
  const bytes = randomBytes(8);
  return `TF${Array.from(bytes, byte => orderCodeAlphabet[byte % orderCodeAlphabet.length]).join("")}`;
}

function presentOrder(record: RechargeOrderRecord): RechargeOrder {
  return {
    orderId: record.orderId, orderCode: record.orderCode, userId: record.userId, userName: record.userName,
    currency: record.currency, amount: amount(record.amountMicros),
    actualAmount: record.actualAmountMicros > 0 ? amount(record.actualAmountMicros) : "",
    payType: record.payType, status: record.status,
    userNote: record.userNote, adminNote: record.adminNote, reviewedBy: record.reviewedBy,
    hasProof: Boolean(record.hasProof), paidReportedAt: record.paidReportedAt ?? 0,
    createdAt: record.createdAt, updatedAt: record.updatedAt, reviewedAt: record.reviewedAt,
  };
}

export function createBilling(dataDirectory: string) {
  let database: Promise<AdminDatabase | undefined> | undefined;
  async function getDatabase() {
    if (database) return database;
    const opening = openDatabase(dataDirectory, false);
    database = opening;
    try {
      const current = await opening;
      if (!current && database === opening) database = undefined;
      return current;
    } catch (error) {
      if (database === opening) database = undefined;
      throw error;
    }
  }
  async function requireDatabase() {
    const db = await getDatabase();
    if (!db) fail("计费数据源尚未初始化，请联系管理员", 503);
    return db;
  }
  async function initialize() {
    const db = await requireDatabase();
    if (!await db.getAdmin()) fail("请先设置超级管理员账号", 409);
    await db.initialize();
    await db.initializeBilling();
    return db;
  }
  async function read(userId: string): Promise<BillingSnapshot> {
    z.uuid().parse(userId);
    const db = await getDatabase();
    const wallets = db ? (await db.getWallets(userId)).map(storedWallet) : [];
    const records = db ? (await db.listBillingRecords(userId, 20)).map(storedRecord) : [];
    if (wallets.some(wallet => wallet.userId !== userId) || records.some(record => record.userId !== userId)) {
      fail("计费记录归属不一致，请联系管理员", 503);
    }
    return {
      wallets: (["CNY", "USD"] as const).map(currency => {
        const wallet = wallets.find(item => item.currency === currency);
        const balance = BigInt(wallet?.balanceMicros ?? 0);
        const reserved = BigInt(wallet?.reservedMicros ?? 0);
        return { currency, balance: amount(balance), reserved: amount(reserved), available: amount(balance - reserved) };
      }),
      // ACT: 账号页仅展示最近 20 笔；完整账目始终保留在 SQL，不通过裁剪结果清理历史。
      transactions: records.map(record => ({
        id: record.requestId, kind: record.kind, status: record.status,
        // reserved 展示预占额，settled 展示实扣额，released 展示 0；SQL 实扣金额不变。
        amount: amount(record.status === "reserved" ? record.reservedMicros : record.amountMicros),
        currency: record.currency, createdAt: record.createdAt,
        label: typeof record.details.label === "string" ? record.details.label.slice(0, 128) : "",
        note: typeof record.details.note === "string" ? record.details.note.slice(0, 256)
          : typeof record.usage?.releaseReason === "string" ? record.usage.releaseReason.slice(0, 256) : "",
      })),
    };
  }
  async function ownedRecord(db: AdminDatabase, requestId: string, userId: string) {
    z.uuid().parse(requestId);
    z.uuid().parse(userId);
    const raw = await db.getBillingRecord(requestId);
    if (!raw) fail("计费记录不存在", 404);
    const record = storedRecord(raw);
    if (record.userId !== userId || record.kind !== "model") fail("无权操作此计费记录", 403);
    return record;
  }
  return {
    async initialize() { await initialize(); },
    read,
    async getCharge(requestId: string, userId: string): Promise<BillingChargeReceipt> {
      const record = await ownedRecord(await requireDatabase(), requestId, userId);
      return {
        status: record.status, currency: record.currency,
        amount: amount(record.status === "reserved" ? record.reservedMicros : record.amountMicros),
      };
    },
    async credit(input: BillingCredit): Promise<BillingSnapshot> {
      const value = billingCreditSchema.parse(input);
      const db = await initialize();
      if (!await db.getUserById(value.userId)) fail("账号不存在", 404);
      const amountMicros = safeMicros(micros(value.amount));
      const note = value.note ?? "";
      const requestHash = createHash("sha256").update(JSON.stringify({
        kind: "credit", userId: value.userId, currency: value.currency, amountMicros, note,
      })).digest("hex");
      const result = await db.creditWallet({
        requestId: value.requestId, userId: value.userId, currency: value.currency, amountMicros,
        requestHash, details: { note }, createdAt: Date.now(),
      });
      if (result === "duplicate") {
        const previous = await db.getBillingRecord(value.requestId);
        if (!previous || previous.kind !== "credit" || previous.userId !== value.userId || previous.requestHash !== requestHash) {
          fail("请求标识已被其他操作使用", 409);
        }
        storedRecord(previous);
      }
      return read(value.userId);
    },
    async reserve(input: { userId: string; requestId: string; requestHash: string; route: ModelRoute; revision: number; maximumUsage: BillingUsage; recoverExisting?: boolean }) {
      const value = reserveSchema.parse(input);
      if (!value.route.enabled) fail("模型路由已停用", 403);
      const quote = calculateModelPrice(value.route.salePrice, value.maximumUsage);
      if (!quote) fail("无法确定本次请求的计费用量", 400);
      const reservedMicros = safeMicros(micros(quote.amount));
      const db = await requireDatabase();
      const user = await db.getUserById(value.userId);
      if (!user) fail("账号不存在", 404);
      if (user.disabled) fail("账号已禁用", 403);
      const details = {
        routeId: value.route.id, label: value.route.label, type: value.route.type, revision: value.revision,
        salePrice: value.route.salePrice, costPrice: value.route.costPrice,
      };
      const result = await db.reserveWallet({
        requestId: value.requestId, userId: value.userId, currency: quote.currency, reservedMicros,
        requestHash: value.requestHash, details, createdAt: Date.now(),
      });
      if (result === "insufficient") fail("余额不足，请联系管理员充值", 402);
      if (result === "duplicate") {
        const previous = await db.getBillingRecord(value.requestId);
        if (!previous || previous.kind !== "model" || previous.userId !== value.userId || previous.requestHash !== value.requestHash) {
          fail("请求标识已被其他操作使用", 409);
        }
        storedRecord(previous);
        if (value.recoverExisting && previous.status === "reserved") {
          const previousDetails = chargeDetailsSchema.safeParse(previous.details);
          if (!previousDetails.success || previousDetails.data.routeId !== value.route.id || previousDetails.data.revision !== value.revision
            || previous.currency !== quote.currency || previous.reservedMicros !== reservedMicros
            || JSON.stringify(previousDetails.data.salePrice) !== JSON.stringify(value.route.salePrice)
            || JSON.stringify(previousDetails.data.costPrice) !== JSON.stringify(value.route.costPrice)) {
            fail("计费请求与原预占记录不一致", 409);
          }
          return { id: previous.requestId, amount: amount(previous.reservedMicros), currency: previous.currency, reused: true };
        }
        fail("请求已处理，请勿重复提交", 409);
      }
      return { id: value.requestId, amount: quote.amount, currency: quote.currency, reused: false };
    },
    async settle(requestId: string, userId: string, usage: BillingUsage): Promise<BillingSettlement> {
      const db = await requireDatabase();
      let record = await ownedRecord(db, requestId, userId);
      if (record.status !== "reserved") return settlement(record);
      const details = chargeDetailsSchema.safeParse(record.details);
      if (!details.success || details.data.salePrice.currency !== record.currency) fail("计费记录无效，请联系管理员", 503);
      const counts = billingUsageSchema.parse(usage);
      const quote = calculateModelPrice(details.data.salePrice, counts);
      if (!quote) fail("无法确定本次请求的实际计费用量", 400);
      const actual = micros(quote.amount);
      const held = BigInt(record.reservedMicros);
      const capped = actual > held;
      const charged = capped ? held : actual;
      const cost = details.data.costPrice ? calculateModelPrice(details.data.costPrice, counts) : null;
      const recordedUsage: Record<string, unknown> = {
        ...counts, capped, calculatedAmount: quote.amount,
        costAmount: cost?.amount ?? null, costCurrency: cost?.currency ?? null,
      };
      if (await db.settleWallet(requestId, userId, safeMicros(charged), recordedUsage, Date.now())) {
        return { amount: amount(charged), currency: record.currency, capped, status: "settled" };
      }
      record = await ownedRecord(db, requestId, userId);
      if (record.status === "reserved") fail("计费状态发生冲突，请联系管理员", 409);
      return settlement(record);
    },
    async release(requestId: string, userId: string, metadata?: BillingReleaseMetadata) {
      const audit = metadata === undefined ? undefined : releaseMetadataSchema.parse(metadata);
      const db = await requireDatabase();
      const record = await ownedRecord(db, requestId, userId);
      if (record.status !== "reserved") return;
      if (await db.releaseWallet(requestId, userId, Date.now(), audit
        ? { releasedBy: audit.actorId, releaseReason: audit.reason } : undefined)) return;
      if ((await ownedRecord(db, requestId, userId)).status === "reserved") fail("计费状态发生冲突，请联系管理员", 409);
    },
    async createRechargeOrder(input: { userId: string; userName: string; currency?: BillingCurrency; amount: string; payType: RechargePayType; userNote?: string }): Promise<RechargeOrder> {
      z.uuid().parse(input.userId);
      const parsed = rechargeCreateSchema.parse({
        currency: input.currency ?? "CNY", amount: input.amount, payType: input.payType, userNote: input.userNote,
      });
      const db = await initialize();
      const user = await db.getUserById(input.userId);
      if (!user) fail("账号不存在", 404);
      if (user.disabled) fail("账号已禁用", 403);
      const amountMicros = safeMicros(micros(parsed.amount));
      const now = Date.now();
      const orderId = randomUUID();
      const record = {
        orderId, orderCode: createOrderCode(), userId: input.userId, userName: user.userName,
        currency: parsed.currency, amountMicros, payType: parsed.payType, userNote: parsed.userNote ?? "", createdAt: now,
      };
      await db.createRechargeOrder(record);
      return presentOrder({ ...record, actualAmountMicros: 0, status: "pending", adminNote: "", reviewedBy: "", hasProof: false, paidReportedAt: 0, updatedAt: now, reviewedAt: 0 });
    },
    async markRechargeOrderPaid(orderId: string, userId: string, input: { hasProof?: boolean; userNote?: string }): Promise<RechargeOrder> {
      z.uuid().parse(orderId);
      z.uuid().parse(userId);
      const db = await initialize();
      const existing = await db.getRechargeOrder(orderId);
      if (!existing) fail("充值订单不存在", 404);
      if (existing.userId !== userId) fail("无权操作此订单", 403);
      if (existing.status !== "pending") fail("当前订单状态不能提交付款凭证", 409);
      const nextNote = input.userNote !== undefined ? input.userNote.trim().slice(0, 256) : undefined;
      const now = Date.now();
      const updated = await db.markRechargeOrderPaid(orderId, userId, {
        ...(input.hasProof ? { hasProof: true } : {}),
        ...(nextNote !== undefined ? { userNote: nextNote } : {}),
        at: now,
      });
      if (!updated) fail("订单状态已变更，请刷新后重试", 409);
      const refreshed = await db.getRechargeOrder(orderId);
      return presentOrder(refreshed ?? { ...existing, hasProof: Boolean(existing.hasProof || input.hasProof), userNote: nextNote ?? existing.userNote, paidReportedAt: now, updatedAt: now });
    },
    async listRechargeOrders(options: Partial<ListRechargeOrderOptions>): Promise<RechargeOrderPage> {
      const parsed = rechargeOrderListSchema.parse({
        status: options.status ?? "all", search: options.search ?? "", page: options.page ?? 1, pageSize: options.pageSize ?? 20,
      });
      const db = await getDatabase();
      if (!db) return { items: [], total: 0, page: parsed.page, pageSize: parsed.pageSize };
      const result = await db.listRechargeOrders({ ...parsed, ...(options.userId ? { userId: z.uuid().parse(options.userId) } : {}) });
      return { items: result.items.map(presentOrder), total: result.total, page: parsed.page, pageSize: parsed.pageSize };
    },
    async getRechargeOrder(orderId: string): Promise<RechargeOrder | null> {
      z.uuid().parse(orderId);
      const db = await getDatabase();
      if (!db) return null;
      const found = await db.getRechargeOrder(orderId);
      return found ? presentOrder(found) : null;
    },
    async getRechargeOrderByCode(orderCode: string): Promise<RechargeOrder | null> {
      const code = z.string().trim().min(4).max(24).parse(orderCode);
      const db = await getDatabase();
      if (!db) return null;
      const found = await db.getRechargeOrderByCode(code);
      return found ? presentOrder(found) : null;
    },
    async cancelRechargeOrder(orderId: string, userId: string): Promise<RechargeOrder> {
      z.uuid().parse(orderId);
      z.uuid().parse(userId);
      const db = await initialize();
      const existing = await db.getRechargeOrder(orderId);
      if (!existing) fail("充值订单不存在", 404);
      if (existing.userId !== userId) fail("无权操作此订单", 403);
      if (existing.status !== "pending") fail("当前订单状态不能取消", 409);
      const updated = await db.transitionRechargeOrder(orderId, "cancelled", { at: Date.now() }, userId);
      if (!updated) fail("订单状态已变更，请刷新后重试", 409);
      const next = await db.getRechargeOrder(orderId);
      return presentOrder(next ?? { ...existing, status: "cancelled", updatedAt: Date.now() });
    },
    async approveRechargeOrder(orderId: string, actorId: string, options: { actualAmount: string; allowMismatch?: boolean; adminNote?: string }): Promise<RechargeOrder> {
      z.uuid().parse(orderId);
      const actualMicros = safeMicros(micros(options.actualAmount.trim()));
      if (actualMicros < 1) fail("实收金额必须大于 0", 400);
      const rawNote = (options.adminNote ?? "").trim().slice(0, 256);
      const db = await initialize();
      const existing = await db.getRechargeOrder(orderId);
      if (!existing) fail("充值订单不存在", 404);
      if (existing.status === "rejected" || existing.status === "cancelled") fail("该订单已关闭，无法确认到账", 409);
      const isMismatch = actualMicros !== existing.amountMicros;
      if (existing.status === "pending" && isMismatch && !options.allowMismatch) {
        fail(`实收金额（${amount(actualMicros)} ${existing.currency}）与订单申请金额（${amount(existing.amountMicros)} ${existing.currency}）不一致，请核对后拒绝或勾选“按实收金额入账”`, 400);
      }
      const autoMismatchNote = isMismatch
        ? `订单申请 ${amount(existing.amountMicros)} ${existing.currency}，按实收 ${amount(actualMicros)} ${existing.currency} 入账`
        : "";
      const savedAdminNote = [autoMismatchNote, rawNote].filter(Boolean).join("；").slice(0, 256);
      if (existing.status === "pending") {
        const transitioned = await db.transitionRechargeOrder(orderId, "approved", {
          actualAmountMicros: actualMicros, adminNote: savedAdminNote, reviewedBy: actorId, at: Date.now(),
        });
        if (!transitioned) {
          const refreshed = await db.getRechargeOrder(orderId);
          if (!refreshed || refreshed.status !== "approved") fail("订单状态已变更，请刷新后重试", 409);
        }
      }
      // 使用 orderId 作为账本 requestId，确保重复确认或中断重试都不会重复入账。
      const finalOrder = await db.getRechargeOrder(orderId) ?? existing;
      const creditMicros = finalOrder.actualAmountMicros > 0 ? finalOrder.actualAmountMicros : finalOrder.amountMicros;
      const finalCreditNote = finalOrder.adminNote || `充值订单 ${finalOrder.orderCode}（${finalOrder.payType === "wechat" ? "微信" : "支付宝"}）`;
      const finalCreditHash = createHash("sha256").update(JSON.stringify({
        kind: "credit", userId: finalOrder.userId, currency: finalOrder.currency, amountMicros: creditMicros, note: finalCreditNote,
      })).digest("hex");
      const creditResult = await db.creditWallet({
        requestId: finalOrder.orderId, userId: finalOrder.userId, currency: finalOrder.currency,
        amountMicros: creditMicros, requestHash: finalCreditHash,
        details: { note: finalCreditNote, orderCode: finalOrder.orderCode, payType: finalOrder.payType },
        createdAt: Date.now(),
      });
      if (creditResult === "duplicate") {
        const ledger = await db.getBillingRecord(finalOrder.orderId);
        if (!ledger || ledger.kind !== "credit" || ledger.userId !== finalOrder.userId || ledger.amountMicros !== creditMicros) {
          fail("订单入账记录不一致，请联系管理员", 409);
        }
      }
      return presentOrder(finalOrder);
    },
    async rejectRechargeOrder(orderId: string, actorId: string, adminNote?: string): Promise<RechargeOrder> {
      z.uuid().parse(orderId);
      const note = (adminNote ?? "").trim().slice(0, 256);
      const db = await initialize();
      const existing = await db.getRechargeOrder(orderId);
      if (!existing) fail("充值订单不存在", 404);
      if (existing.status !== "pending") fail("当前订单状态不能拒绝", 409);
      const transitioned = await db.transitionRechargeOrder(orderId, "rejected", { adminNote: note, reviewedBy: actorId, at: Date.now() });
      if (!transitioned) fail("订单状态已变更，请刷新后重试", 409);
      const next = await db.getRechargeOrder(orderId);
      return presentOrder(next ?? { ...existing, status: "rejected", adminNote: note, reviewedBy: actorId, updatedAt: Date.now() });
    },
  };
}
