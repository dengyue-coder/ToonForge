import { Router } from "express";
import { z } from "zod";
import { authorize } from "@/utils/multiTenant";
import { getOrderProof } from "@/utils/paymentReceiver";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";

const querySchema = { orderId: z.uuid() };

export default Router().get("/", validateFields(querySchema, "query"), async (req, res) => {
  await authorize(req);
  const orderId = String(req.query.orderId ?? "");
  res.set("Cache-Control", "no-store").json(success({ orderId, proofDataUrl: getOrderProof(orderId) }));
});
