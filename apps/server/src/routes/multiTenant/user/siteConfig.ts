import { Router } from "express";
import { getPublicSiteConfig } from "@/utils/siteConfig";
import { success } from "@/lib/responseFormat";

export default Router().get("/", (_req, res) => {
  res.set("Cache-Control", "no-store").json(success(getPublicSiteConfig()));
});
