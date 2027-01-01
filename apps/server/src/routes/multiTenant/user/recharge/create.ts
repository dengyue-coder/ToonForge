import { Router } from "express";
import { rechargeCreateSchema } from "@toonforge/multi-tenant-billing/config";
import u from "@/utils";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import { getPaymentReceiver } from "@/utils/paymentReceiver";
import { isAlipayAutoEnabled, precreateAlipayOrder } from "@/utils/alipay";

export default Router().post("/", validateFields(rechargeCreateSchema.shape), async (req, res) => {
  const input = rechargeCreateSchema.parse(req.body);
  if (input.payType === "alipay" && isAlipayAutoEnabled()) {
    if (input.currency !== "CNY") {
      res.status(400).json({ code: 400, data: null, message: "支付宝当面付仅支持 CNY 币种" });
      return;
    }
    const order = await u.multiTenant.createOwnRechargeOrder(req, input);
    try {
      const { qrCode } = await precreateAlipayOrder({
        outTradeNo: order.orderCode,
        totalAmount: order.amount,
        subject: `ToonForge 余额充值 ¥${order.amount}`,
      });
      res.set("Cache-Control", "no-store").json(success({ order, payUrl: qrCode, mode: "alipayAuto" }));
      return;
    } catch (cause) {
      await u.multiTenant.cancelOwnRechargeOrder(req, order.orderId).catch(() => {});
      throw cause;
    }
  }
  const receiver = getPaymentReceiver(input.payType);
  if (!receiver) {
    res.status(400).json({ code: 400, data: null, message: input.payType === "wechat" ? "管理员尚未配置微信收款码" : "管理员尚未配置支付宝收款方式" });
    return;
  }
  const order = await u.multiTenant.createOwnRechargeOrder(req, input);
  res.set("Cache-Control", "no-store").json(success({ order, payUrl: receiver.payUrl, mode: "manualQr" }));
});
