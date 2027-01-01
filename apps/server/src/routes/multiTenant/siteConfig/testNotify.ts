import { Router } from "express";
import { authorize } from "@/utils/multiTenant";
import { sendRechargeWebhookNotice } from "@/utils/siteConfig";
import { success } from "@/lib/responseFormat";

export default Router().post("/", async (req, res) => {
  await authorize(req);
  const result = await sendRechargeWebhookNotice(
    "ToonForge 收款提醒测试",
    "这是一条测试通知。以后有用户提交付款凭证时，你会立刻收到这样的提醒消息。",
  );
  res.set("Cache-Control", "no-store").json(success(result));
});
