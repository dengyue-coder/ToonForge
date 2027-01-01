import { Router } from "express";
import { z } from "zod";
import u from "@/utils";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";

const querySchema = {
  status: z.enum(["all", "pending", "approved", "rejected", "cancelled"]).optional(),
  search: z.string().trim().max(64).optional(),
  page: z.coerce.number().int().min(1).max(100000000).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
};

export default Router().get("/", validateFields(querySchema, "query"), async (req, res) => {
  const status = typeof req.query.status === "string" && ["all", "pending", "approved", "rejected", "cancelled"].includes(req.query.status)
    ? req.query.status as "all" | "pending" | "approved" | "rejected" | "cancelled" : "all";
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const page = Number(req.query.page ?? 1);
  const pageSize = Number(req.query.pageSize ?? 20);
  res.set("Cache-Control", "no-store").json(success(await u.multiTenant.listOwnRechargeOrders(req, { status, search, page, pageSize })));
});
