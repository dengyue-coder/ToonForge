import { Router } from "express";
import { rechargeCancelSchema } from "@toonforge/multi-tenant-billing/config";
import u from "@/utils";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";

export default Router().post("/", validateFields(rechargeCancelSchema.shape), async (req, res) => {
  const input = rechargeCancelSchema.parse(req.body);
  res.set("Cache-Control", "no-store").json(success(await u.multiTenant.cancelOwnRechargeOrder(req, input.orderId)));
});
