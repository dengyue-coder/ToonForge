import { Router } from "express";
import { authorize } from "@/utils/multiTenant";
import { sendRechargeEmailNotice, sendRechargeWebhookNotice } from "@/utils/siteConfig";
import { success } from "@/lib/responseFormat";

export default Router().post("/", async (req, res) => {
  await authorize(req);
  const channel = typeof req.body?.channel === "string" ? req.body.channel : "webhook";
  if (channel === "email") {
    const result = await sendRechargeEmailNotice(
      "ToonForge 充值邮件提醒测试",
      "这是一封来自 ToonForge 的测试邮件。\n以后只要有用户创建充值订单、提交付款核验或支付宝自动到账，系统都会第一时间向此邮箱发送通知。",
    );
    res.set("Cache-Control", "no-store").json(success(result));
    return;
  }
  const result = await sendRechargeWebhookNotice(
    "ToonForge 收款提醒测试",
    "这是一条测试通知。以后有用户充值时，你会立刻收到这样的提醒消息。",
  );
  res.set("Cache-Control", "no-store").json(success(result));
});
