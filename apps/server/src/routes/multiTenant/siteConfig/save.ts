import { Router } from "express";
import { authorize } from "@/utils/multiTenant";
import { saveSiteConfig, siteConfigSchema } from "@/utils/siteConfig";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";

export default Router().put("/", validateFields(siteConfigSchema.shape), async (req, res) => {
  await authorize(req);
  res.set("Cache-Control", "no-store").json(success(saveSiteConfig(siteConfigSchema.parse(req.body))));
});
