import { Router } from "express";
import { authorize } from "@/utils/multiTenant";
import { saveSiteConfig, siteConfigSaveSchema } from "@/utils/siteConfig";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";

export default Router().put("/", validateFields(siteConfigSaveSchema.shape), async (req, res) => {
  await authorize(req);
  res.set("Cache-Control", "no-store").json(success(saveSiteConfig(siteConfigSaveSchema.parse(req.body))));
});
