import { Router } from "express";
import { rechargeSubmitProofSchema } from "@toonforge/multi-tenant-billing/config";
import u from "@/utils";
import { saveOrderProof } from "@/utils/paymentReceiver";
import { sendRechargeNotifications } from "@/utils/siteConfig";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";

export default Router().post("/", validateFields(rechargeSubmitProofSchema.shape), async (req, res) => {
  const input = rechargeSubmitProofSchema.parse(req.body);
  const hasProof = Boolean(input.proofDataUrl);
  // 先校验归属与待审核状态，再落盘凭证，避免越权写入其他订单凭证文件。
  const order = await u.multiTenant.markOwnRechargeOrderPaid(req, input.orderId, {
    hasProof: false,
    ...(input.userNote !== undefined ? { userNote: input.userNote } : {}),
  });
  let finalOrder = order;
  if (hasProof && input.proofDataUrl) {
    saveOrderProof(order.orderId, input.proofDataUrl);
    finalOrder = await u.multiTenant.markOwnRechargeOrderPaid(req, order.orderId, { hasProof: true });
  }
  const payLabel = finalOrder.payType === "wechat" ? "微信" : "支付宝";
  void sendRechargeNotifications(
    `ToonForge 充值待核验（用户已付款）：¥${finalOrder.amount}`,
    `用户：${finalOrder.userName}\n订单码：${finalOrder.orderCode}\n方式：${payLabel}\n凭证截图：${finalOrder.hasProof ? "已上传" : "未上传"}${finalOrder.userNote ? `\n用户备注：${finalOrder.userNote}` : ""}\n请核对手机收款金额后前往后台「充值订单」确认入账。`,
  );
  res.set("Cache-Control", "no-store").json(success(finalOrder));
});
