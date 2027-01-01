import { Router } from "express";
import { authorize } from "@/utils/multiTenant";
import { cleanExpiredUserMedia } from "@/utils/siteConfig/retention";
import { success } from "@/lib/responseFormat";

export default Router().post("/", async (req, res) => {
  await authorize(req);
  const result = await cleanExpiredUserMedia();
  res.set("Cache-Control", "no-store").json(success(result));
});
