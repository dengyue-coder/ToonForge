import { Router } from "express";
import { authorize } from "@/utils/multiTenant";
import { alipayConfigSaveSchema, saveAlipayConfig } from "@/utils/alipay";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";

export default Router().put("/", validateFields(alipayConfigSaveSchema.shape), async (req, res) => {
  await authorize(req);
  res.set("Cache-Control", "no-store").json(success(saveAlipayConfig(alipayConfigSaveSchema.parse(req.body))));
});
