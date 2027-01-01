import { Router } from "express";
import { z } from "zod";
import u from "@/utils";
import { isAlipayAutoEnabled, queryAlipayOrder } from "@/utils/alipay";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";

const querySchema = { orderId: z.uuid() };

export default Router().get("/", validateFields(querySchema, "query"), async (req, res) => {
  const orderId = String(req.query.orderId ?? "");
  let order = await u.multiTenant.getOwnRechargeOrder(req, orderId);
  if (order.status === "pending" && order.payType === "alipay" && isAlipayAutoEnabled()) {
    try {
      const trade = await queryAlipayOrder(order.orderCode);
      if (trade.tradeStatus === "TRADE_SUCCESS" || trade.tradeStatus === "TRADE_FINISHED") {
        const paidAmount = trade.totalAmount || trade.receiptAmount;
        if (paidAmount) {
          order = await u.multiTenant.settleAlipayAutoOrder({
            orderCode: order.orderCode,
            tradeNo: trade.tradeNo,
            paidAmount,
          });
        }
      }
    } catch {
      // 未扫码或尚未创建交易时支付宝返回 ACQ.TRADE_NOT_EXIST，保持 pending 继续等待。
    }
  }
  res.set("Cache-Control", "no-store").json(success(order));
});
