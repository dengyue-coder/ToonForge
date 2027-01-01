import type { Request } from "express";
import type { ModelProvider, ModelRoute } from "@toonforge/multi-tenant-models/config";
import type { BillingCredit, BillingCurrency, RechargeOrderStatus, RechargePayType } from "@toonforge/multi-tenant-billing/config";
import { authorize } from "./index";
import { requestIdentity } from "./runtime";
import { modelGateway } from "./gateway";
import { assertAppRequest } from "@/utils/mcp/control";
import { sendRechargeNotifications } from "@/utils/siteConfig";

export async function getModelRouting(req: Request) {
  await authorize(req);
  return modelGateway.read();
}

export async function getAvailableModels(req: Request) {
  await authorize(req);
  return modelGateway.available();
}

export async function saveModelRouting(req: Request, input: ModelRoute[], expectedRevision: number) {
  await authorize(req);
  return modelGateway.save(input, expectedRevision);
}

export async function configureModelCloud(req: Request, token: string | undefined, expectedRevision: number, signal: AbortSignal) {
  await authorize(req);
  return modelGateway.configureCloud(token, expectedRevision, signal);
}

export async function getModelProviders(req: Request) {
  await authorize(req);
  return modelGateway.getProviders();
}

export async function saveModelProviders(req: Request, providers: ModelProvider[], expectedRevision: number) {
  await authorize(req);
  return modelGateway.saveProviders(providers, expectedRevision);
}

export async function inspectModelProvider(req: Request, kind: ModelProvider["kind"], source: string, config: ModelProvider["config"], models?: unknown) {
  await authorize(req);
  return modelGateway.inspectProvider(kind, source, config, models);
}

export async function getUserBilling(req: Request, userId: string) {
  await authorize(req);
  return modelGateway.readBalance(userId);
}

export async function creditUserBalance(req: Request, input: BillingCredit) {
  await authorize(req);
  return modelGateway.credit(input);
}

export async function releaseUserReservation(req: Request, userId: string, requestId: string, reason: string) {
  await authorize(req);
  return modelGateway.releaseReservation(userId, requestId, { actorId: "admin", reason });
}

export async function readOwnBalance(req: Request) {
  assertAppRequest(req);
  const user = requestIdentity(req);
  if (!user) throw Object.assign(new Error("请先登录 ToonForge"), { status: 401 });
  if (user.role !== "user") return { wallets: [], transactions: [] };
  return modelGateway.readBalance(user.id);
}

export async function listRechargeOrders(req: Request, query: { status: "all" | RechargeOrderStatus; search: string; page: number; pageSize: number }) {
  await authorize(req);
  return modelGateway.listRechargeOrders(query);
}

export async function approveRechargeOrder(req: Request, orderId: string, options: { actualAmount: string; allowMismatch?: boolean; adminNote?: string }) {
  await authorize(req);
  return modelGateway.approveRechargeOrder(orderId, "admin", options);
}

export async function rejectRechargeOrder(req: Request, orderId: string, adminNote?: string) {
  await authorize(req);
  return modelGateway.rejectRechargeOrder(orderId, "admin", adminNote);
}

export async function createOwnRechargeOrder(req: Request, input: { currency?: BillingCurrency; amount: string; payType: RechargePayType; userNote?: string }) {
  assertAppRequest(req);
  const user = requestIdentity(req);
  if (!user || user.role !== "user") throw Object.assign(new Error("请先登录普通用户账号"), { status: 401 });
  return modelGateway.createRechargeOrder({ userId: user.id, userName: user.userName, ...input });
}

export async function listOwnRechargeOrders(req: Request, query: { status: "all" | RechargeOrderStatus; search: string; page: number; pageSize: number }) {
  assertAppRequest(req);
  const user = requestIdentity(req);
  if (!user || user.role !== "user") throw Object.assign(new Error("请先登录普通用户账号"), { status: 401 });
  return modelGateway.listRechargeOrders({ ...query, userId: user.id });
}

export async function cancelOwnRechargeOrder(req: Request, orderId: string) {
  assertAppRequest(req);
  const user = requestIdentity(req);
  if (!user || user.role !== "user") throw Object.assign(new Error("请先登录普通用户账号"), { status: 401 });
  return modelGateway.cancelRechargeOrder(orderId, user.id);
}

export async function markOwnRechargeOrderPaid(req: Request, orderId: string, input: { hasProof?: boolean; userNote?: string }) {
  assertAppRequest(req);
  const user = requestIdentity(req);
  if (!user || user.role !== "user") throw Object.assign(new Error("请先登录普通用户账号"), { status: 401 });
  return modelGateway.markRechargeOrderPaid(orderId, user.id, input);
}

export async function getOwnRechargeOrder(req: Request, orderId: string) {
  assertAppRequest(req);
  const user = requestIdentity(req);
  if (!user || user.role !== "user") throw Object.assign(new Error("请先登录普通用户账号"), { status: 401 });
  const order = await modelGateway.getRechargeOrder(orderId);
  if (!order) throw Object.assign(new Error("充值订单不存在"), { status: 404 });
  if (order.userId !== user.id) throw Object.assign(new Error("无权访问此订单"), { status: 403 });
  return order;
}

export async function settleAlipayAutoOrder(input: { orderCode: string; tradeNo: string; paidAmount: string }) {
  const order = await modelGateway.getRechargeOrderByCode(input.orderCode);
  if (!order) throw Object.assign(new Error("充值订单不存在"), { status: 404 });
  if (order.payType !== "alipay" || order.currency !== "CNY") {
    throw Object.assign(new Error("订单支付方式或币种不匹配"), { status: 400 });
  }
  if (order.status === "approved") return order;
  const note = input.tradeNo ? `支付宝自动核验到账（交易号 ${input.tradeNo}）` : "支付宝自动核验到账";
  const settled = await modelGateway.approveRechargeOrder(order.orderId, "alipayAuto", {
    actualAmount: input.paidAmount,
    allowMismatch: false,
    adminNote: note,
  });
  void sendRechargeNotifications(
    `ToonForge 支付宝自动到账成功：¥${settled.actualAmount || settled.amount}`,
    `用户：${settled.userName}\n订单码：${settled.orderCode}\n实收金额：¥${settled.actualAmount || settled.amount} ${settled.currency}${input.tradeNo ? `\n支付宝交易号：${input.tradeNo}` : ""}\n系统已完成 RSA2 验签并自动入账，无需人工处理。`,
  );
  return settled;
}
