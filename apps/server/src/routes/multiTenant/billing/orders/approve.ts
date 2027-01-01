import { Router } from "express";
import { rechargeApproveSchema } from "@toonforge/multi-tenant-billing/config";
import u from "@/utils";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";

export default Router().post("/", validateFields(rechargeApproveSchema.shape), async (req, res) => {
  const input = rechargeApproveSchema.parse(req.body);
  res.set("Cache-Control", "no-store").json(success(await u.multiTenant.approveRechargeOrder(req, input.orderId, {
    actualAmount: input.actualAmount,
    allowMismatch: input.allowMismatch,
    adminNote: input.adminNote,
  })));
});
