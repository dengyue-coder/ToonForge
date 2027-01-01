import { Router } from "express";
import { authorize } from "@/utils/multiTenant";
import { getPaymentReceiver, getPaymentReceiverStatus } from "@/utils/paymentReceiver";
import { success } from "@/lib/responseFormat";

export default Router().get("/", async (req, res) => {
  await authorize(req);
  const status = getPaymentReceiverStatus();
  const wechat = getPaymentReceiver("wechat");
  const alipay = getPaymentReceiver("alipay");
  res.set("Cache-Control", "no-store").json(success({
    status,
    wechatUrl: wechat?.payUrl ?? "",
    alipayUrl: alipay?.payUrl ?? "",
  }));
});
