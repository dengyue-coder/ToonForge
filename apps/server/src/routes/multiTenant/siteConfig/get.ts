import { Router } from "express";
import { authorize } from "@/utils/multiTenant";
import { getSiteConfig } from "@/utils/siteConfig";
import { success } from "@/lib/responseFormat";

export default Router().get("/", async (req, res) => {
  await authorize(req);
  res.set("Cache-Control", "no-store").json(success(getSiteConfig()));
});
