import { Router } from "express";
import { authorize } from "@/utils/multiTenant";
import { getPublicAlipayConfig } from "@/utils/alipay";
import { success } from "@/lib/responseFormat";

export default Router().get("/", async (req, res) => {
  await authorize(req);
  res.set("Cache-Control", "no-store").json(success(getPublicAlipayConfig()));
});
