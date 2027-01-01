import { Router } from "express";
import { rechargeReviewSchema } from "@toonforge/multi-tenant-billing/config";
import u from "@/utils";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";

export default Router().post("/", validateFields(rechargeReviewSchema.shape), async (req, res) => {
  const input = rechargeReviewSchema.parse(req.body);
  res.set("Cache-Control", "no-store").json(success(await u.multiTenant.rejectRechargeOrder(req, input.orderId, input.adminNote)));
});
