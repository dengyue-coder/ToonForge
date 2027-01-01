import { Router } from "express";
import { rechargePresetAmounts } from "@toonforge/multi-tenant-billing/config";
import { getPaymentReceiverStatus } from "@/utils/paymentReceiver";
import { isAlipayAutoEnabled } from "@/utils/alipay";
import { success } from "@/lib/responseFormat";

export default Router().get("/", (_req, res) => {
  const manual = getPaymentReceiverStatus();
  const alipayAuto = isAlipayAutoEnabled();
  res.set("Cache-Control", "no-store").json(success({
    currency: "CNY",
    presets: [...rechargePresetAmounts],
    receivers: {
      wechat: manual.wechat,
      alipay: alipayAuto || manual.alipay,
    },
    alipayAuto,
  }));
});
