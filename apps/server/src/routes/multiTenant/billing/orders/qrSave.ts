import { Router } from "express";
import { z } from "zod";
import { authorize } from "@/utils/multiTenant";
import { savePaymentReceiver } from "@/utils/paymentReceiver";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";

const schema = z.strictObject({
  payType: z.enum(["wechat", "alipay"]),
  dataUrl: z.string().min(32).max(8 * 1024 * 1024),
});

export default Router().post("/", validateFields(schema.shape), async (req, res) => {
  await authorize(req);
  const input = schema.parse(req.body);
  res.set("Cache-Control", "no-store").json(success(savePaymentReceiver(input.payType, input.dataUrl)));
});
