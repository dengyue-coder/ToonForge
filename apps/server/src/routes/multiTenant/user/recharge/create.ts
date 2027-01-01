import { Router } from "express";
import { rechargeCreateSchema } from "@toonforge/multi-tenant-billing/config";
import u from "@/utils";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import { getPaymentReceiver } from "@/utils/paymentReceiver";
import { isAlipayAutoEnabled, precreateAlipayOrder } from "@/utils/alipay";
import { sendRechargeNotifications } from "@/utils/siteConfig";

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
      void sendRechargeNotifications(
        `ToonForge 新充值订单：¥${order.amount}（支付宝自动）`,
        `用户：${order.userName}\n订单码：${order.orderCode}\n金额：¥${order.amount} ${order.currency}\n方式：支付宝官方当面付（支付完成后将自动到账）`,
      );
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
  const payLabel = order.payType === "wechat" ? "微信" : "支付宝";
  void sendRechargeNotifications(
    `ToonForge 新充值订单：¥${order.amount}（${payLabel}）`,
    `用户：${order.userName}\n订单码：${order.orderCode}\n金额：¥${order.amount} ${order.currency}\n方式：${payLabel}收款码${order.userNote ? `\n用户备注：${order.userNote}` : ""}\n请留意手机收款到账，收到款后前往后台「充值订单」核验入账。`,
  );
  res.set("Cache-Control", "no-store").json(success({ order, payUrl: receiver.payUrl, mode: "manualQr" }));
});
