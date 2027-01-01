import { z } from "zod";
import { modelAmountSchema } from "@toonforge/multi-tenant-models/config";

export const billingCurrencySchema = z.enum(["CNY", "USD"]);
export const rechargePayTypeSchema = z.enum(["wechat", "alipay"]);
export const rechargeOrderStatusSchema = z.enum(["pending", "approved", "rejected", "cancelled"]);
export const rechargePresetAmounts = ["10", "30", "50", "100", "200"] as const;
export const rechargeAmountSchema = z.string().trim()
  .regex(/^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/, "金额须为大于 0 的数字，最多 2 位小数")
  .refine(value => Number(value) >= 1 && Number(value) <= 100000, "充值金额须在 1 到 100000 之间");
export const rechargeCreateSchema = z.strictObject({
  currency: billingCurrencySchema.default("CNY"),
  amount: rechargeAmountSchema,
  payType: rechargePayTypeSchema,
  userNote: z.string().trim().max(256).optional(),
});
export const rechargeOrderListSchema = z.object({
  status: z.enum(["all", "pending", "approved", "rejected", "cancelled"]).default("all"),
  search: z.string().trim().max(64).default(""),
  page: z.number().int().min(1).max(100000000).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
});
export const rechargeReviewSchema = z.strictObject({
  orderId: z.uuid(),
  adminNote: z.string().trim().max(256).optional(),
});
export const rechargeApproveSchema = z.strictObject({
  orderId: z.uuid(),
  actualAmount: rechargeAmountSchema,
  allowMismatch: z.boolean().optional(),
  adminNote: z.string().trim().max(256).optional(),
});
export const rechargeSubmitProofSchema = z.strictObject({
  orderId: z.uuid(),
  userNote: z.string().trim().max(256).optional(),
  proofDataUrl: z.string().min(32).max(8 * 1024 * 1024).optional(),
});
export const rechargeCancelSchema = z.strictObject({
  orderId: z.uuid(),
});
export const billingCreditSchema = z.strictObject({
  userId: z.uuid(),
  currency: billingCurrencySchema,
  amount: modelAmountSchema.refine(value => /[1-9]/.test(value), "充值金额必须大于 0"),
  requestId: z.uuid(),
  note: z.string().trim().max(256).optional(),
});
const tokenCount = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const billingUsageSchema = z.strictObject({
  input: tokenCount.optional(),
  output: tokenCount.optional(),
  cacheRead: tokenCount.optional(),
  cacheWrite: tokenCount.optional(),
  requests: tokenCount.optional(),
  seconds: z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
});

export type BillingCurrency = z.infer<typeof billingCurrencySchema>;
export type BillingCredit = z.infer<typeof billingCreditSchema>;
export type BillingUsage = z.infer<typeof billingUsageSchema>;
export type BillingWallet = { currency: BillingCurrency; balance: string; reserved: string; available: string };
export type BillingTransaction = {
  id: string;
  kind: "credit" | "model";
  status: "reserved" | "settled" | "released";
  amount: string;
  currency: BillingCurrency;
  createdAt: number;
  label: string;
  note: string;
};
export type BillingSnapshot = { wallets: BillingWallet[]; transactions: BillingTransaction[] };
export type BillingChargeReceipt = { status: "reserved" | "settled" | "released"; amount: string; currency: BillingCurrency };
export type BillingReleaseMetadata = { actorId: string; reason: string };
export type BillingSettlement = { amount: string; currency: BillingCurrency; capped: boolean; status: "settled" | "released" };
export type RechargePayType = z.infer<typeof rechargePayTypeSchema>;
export type RechargeOrderStatus = z.infer<typeof rechargeOrderStatusSchema>;
export type RechargeOrder = {
  orderId: string;
  orderCode: string;
  userId: string;
  userName: string;
  currency: BillingCurrency;
  amount: string;
  actualAmount: string;
  payType: RechargePayType;
  status: RechargeOrderStatus;
  userNote: string;
  adminNote: string;
  reviewedBy: string;
  hasProof: boolean;
  paidReportedAt: number;
  createdAt: number;
  updatedAt: number;
  reviewedAt: number;
};
export type RechargeOrderPage = { items: RechargeOrder[]; total: number; page: number; pageSize: number };
export type RechargeOrderListOptions = {
  userId?: string;
  status: "all" | RechargeOrderStatus;
  search: string;
  page: number;
  pageSize: number;
};
