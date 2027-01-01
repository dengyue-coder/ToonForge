import { Router } from "express";
import u from "@/utils";
import { getAlipayConfig, verifyAlipaySignature } from "@/utils/alipay";

export default Router().post("/", async (req, res) => {
  const config = getAlipayConfig();
  if (!config.enabled || !config.appId || !config.alipayPublicKey) {
    res.status(503).type("text/plain").send("failure");
    return;
  }
  const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(body)) {
    if (typeof value === "string") params[key] = value;
  }
  if (!verifyAlipaySignature(params, config.alipayPublicKey)) {
    res.status(400).type("text/plain").send("failure");
    return;
  }
  if (params.app_id !== config.appId) {
    res.status(400).type("text/plain").send("failure");
    return;
  }
  const tradeStatus = params.trade_status ?? "";
  if (tradeStatus !== "TRADE_SUCCESS" && tradeStatus !== "TRADE_FINISHED") {
    // 非支付成功状态（如 WAIT_BUYER_PAY / TRADE_CLOSED）确认收到但不入账。
    res.status(200).type("text/plain").send("success");
    return;
  }
  const orderCode = (params.out_trade_no ?? "").trim();
  const paidAmount = (params.total_amount ?? "").trim();
  const tradeNo = (params.trade_no ?? "").trim();
  if (!orderCode || !paidAmount) {
    res.status(400).type("text/plain").send("failure");
    return;
  }
  try {
    await u.multiTenant.settleAlipayAutoOrder({ orderCode, tradeNo, paidAmount });
    res.status(200).type("text/plain").send("success");
  } catch (cause) {
    console.error("[支付宝回调入账失败]:", cause);
    res.status(400).type("text/plain").send("failure");
  }
});
