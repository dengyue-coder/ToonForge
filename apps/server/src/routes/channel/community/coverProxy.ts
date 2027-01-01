import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";

const querySchema = {
  url: z.string().min(10).max(2048),
};

const allowedHostPattern = /(?:^|\.)(?:volces\.com|toonflow\.net)$/i;

export default Router().get("/", validateFields(querySchema, "query"), async (req, res) => {
  const raw = String(req.query.url ?? "").trim();
  let target: URL;
  try { target = new URL(raw); }
  catch { res.status(400).end(); return; }
  if (target.protocol !== "https:" || target.username || target.password || !allowedHostPattern.test(target.hostname)) {
    res.status(400).end();
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const upstream = await fetch(target.href, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "ToonForge/2.0" },
    });
    if (!upstream.ok) {
      res.status(502).end();
      return;
    }
    const contentType = upstream.headers.get("content-type") ?? "";
    if (!/^image\/(?:png|jpeg|jpg|webp|gif|avif)/i.test(contentType)) {
      res.status(502).end();
      return;
    }
    const bytes = Buffer.from(await upstream.arrayBuffer());
    if (bytes.length > 15 * 1024 * 1024) {
      res.status(502).end();
      return;
    }
    res.set("Content-Type", contentType);
    res.set("Content-Disposition", "inline");
    res.set("Cache-Control", "public, max-age=86400");
    res.send(bytes);
  } catch {
    if (!res.headersSent) res.status(502).end();
  } finally {
    clearTimeout(timer);
  }
});
