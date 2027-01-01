import { createSign, createVerify } from "node:crypto";
import { resolve } from "node:path";
import { existsSync, mkdirSync, readFileSync, writeAtomicSync } from "@toonforge/file";
import { z } from "zod";

export const alipayConfigSaveSchema = z.strictObject({
  enabled: z.boolean(),
  sandbox: z.boolean(),
  appId: z.string().trim().max(64),
  privateKey: z.string().trim().max(8192).optional(),
  alipayPublicKey: z.string().trim().max(8192).optional(),
  notifyBaseUrl: z.string().trim().max(512).refine(value => !value || /^https?:\/\/[^\s/]+(?:\/[^\s]*)?$/.test(value), "回调地址前缀须以 http:// 或 https:// 开头"),
});

export type AlipayConfig = {
  enabled: boolean;
  sandbox: boolean;
  appId: string;
  privateKey: string;
  alipayPublicKey: string;
  notifyBaseUrl: string;
};

export type PublicAlipayConfig = {
  enabled: boolean;
  sandbox: boolean;
  appId: string;
  notifyBaseUrl: string;
  hasPrivateKey: boolean;
  hasAlipayPublicKey: boolean;
};

const defaultConfig: AlipayConfig = {
  enabled: false,
  sandbox: false,
  appId: "",
  privateKey: "",
  alipayPublicKey: "",
  notifyBaseUrl: "",
};

function dataDirectory() {
  return process.env.TOONFLOW_DATA_DIR ? resolve(process.env.TOONFLOW_DATA_DIR) : resolve(process.cwd(), "data");
}

function configPath() {
  return resolve(dataDirectory(), "alipayConfig.json");
}

function wrapPem(raw: string, header: string, footer: string) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.includes("-----BEGIN ")) return trimmed;
  const compact = trimmed.replace(/\s+/g, "");
  const lines = compact.match(/.{1,64}/g) ?? [compact];
  return `${header}\n${lines.join("\n")}\n${footer}`;
}

export function normalizePrivateKey(raw: string) {
  return wrapPem(raw, "-----BEGIN PRIVATE KEY-----", "-----END PRIVATE KEY-----");
}

export function normalizePublicKey(raw: string) {
  return wrapPem(raw, "-----BEGIN PUBLIC KEY-----", "-----END PUBLIC KEY-----");
}

export function getAlipayConfig(): AlipayConfig {
  const path = configPath();
  if (!existsSync(path)) return { ...defaultConfig };
  try {
    const raw = JSON.parse(readFileSync(path, "utf8")) as Partial<AlipayConfig>;
    return {
      enabled: raw.enabled === true,
      sandbox: raw.sandbox === true,
      appId: typeof raw.appId === "string" ? raw.appId.trim() : "",
      privateKey: typeof raw.privateKey === "string" ? raw.privateKey.trim() : "",
      alipayPublicKey: typeof raw.alipayPublicKey === "string" ? raw.alipayPublicKey.trim() : "",
      notifyBaseUrl: typeof raw.notifyBaseUrl === "string" ? raw.notifyBaseUrl.trim().replace(/\/+$/, "") : "",
    };
  } catch {
    return { ...defaultConfig };
  }
}

export function getPublicAlipayConfig(): PublicAlipayConfig {
  const config = getAlipayConfig();
  return {
    enabled: config.enabled,
    sandbox: config.sandbox,
    appId: config.appId,
    notifyBaseUrl: config.notifyBaseUrl,
    hasPrivateKey: config.privateKey.length > 0,
    hasAlipayPublicKey: config.alipayPublicKey.length > 0,
  };
}

export function isAlipayAutoEnabled() {
  const config = getAlipayConfig();
  return config.enabled && !!config.appId && !!config.privateKey && !!config.alipayPublicKey;
}

export function saveAlipayConfig(input: z.infer<typeof alipayConfigSaveSchema>): PublicAlipayConfig {
  const parsed = alipayConfigSaveSchema.parse(input);
  const current = getAlipayConfig();
  const next: AlipayConfig = {
    enabled: parsed.enabled,
    sandbox: parsed.sandbox,
    appId: parsed.appId,
    privateKey: parsed.privateKey !== undefined && parsed.privateKey.length > 0 ? normalizePrivateKey(parsed.privateKey) : current.privateKey,
    alipayPublicKey: parsed.alipayPublicKey !== undefined && parsed.alipayPublicKey.length > 0 ? normalizePublicKey(parsed.alipayPublicKey) : current.alipayPublicKey,
    notifyBaseUrl: parsed.notifyBaseUrl.replace(/\/+$/, ""),
  };
  if (next.enabled) {
    if (!next.appId || !next.privateKey || !next.alipayPublicKey) {
      throw Object.assign(new Error("启用支付宝当面付前，请先填写 AppID、应用私钥和支付宝公钥"), { status: 400 });
    }
    try {
      const probe = createSign("RSA-SHA256");
      probe.update("toonforge-key-check");
      probe.sign(next.privateKey, "base64");
    } catch {
      throw Object.assign(new Error("应用私钥格式无效，请检查是否完整粘贴了 RSA2 私钥"), { status: 400 });
    }
    try {
      const verifier = createVerify("RSA-SHA256");
      verifier.update("toonforge-key-check");
      verifier.verify(next.alipayPublicKey, "AAAA", "base64");
    } catch {
      throw Object.assign(new Error("支付宝公钥格式无效，请检查是否完整粘贴了 RSA2 支付宝公钥"), { status: 400 });
    }
  }
  mkdirSync(dataDirectory(), { recursive: true });
  writeAtomicSync(configPath(), JSON.stringify(next, null, 2), { mode: 0o600 });
  return getPublicAlipayConfig();
}

function alipayTimestamp() {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getUTCFullYear()}-${p(now.getUTCMonth() + 1)}-${p(now.getUTCDate())} ${p(now.getUTCHours())}:${p(now.getUTCMinutes())}:${p(now.getUTCSeconds())}`;
}

export function buildSignContent(params: Record<string, string | undefined>, excludeSignType = false) {
  return Object.keys(params)
    .filter(key => key !== "sign" && (!excludeSignType || key !== "sign_type"))
    .filter(key => params[key] !== undefined && params[key] !== "")
    .sort()
    .map(key => `${key}=${params[key]}`)
    .join("&");
}

export function signAlipayParams(params: Record<string, string | undefined>, privateKey: string) {
  const signer = createSign("RSA-SHA256");
  signer.update(buildSignContent(params, false), "utf8");
  return signer.sign(normalizePrivateKey(privateKey), "base64");
}

export function verifyAlipaySignature(params: Record<string, string | undefined>, alipayPublicKey: string) {
  const sign = params.sign;
  if (!sign || params.sign_type !== "RSA2") return false;
  try {
    const verifier = createVerify("RSA-SHA256");
    verifier.update(buildSignContent(params, true), "utf8");
    return verifier.verify(normalizePublicKey(alipayPublicKey), sign, "base64");
  } catch {
    return false;
  }
}

function gatewayUrl(sandbox: boolean) {
  return sandbox
    ? "https://openapi-sandbox.dl.alipaydev.com/gateway.do"
    : "https://openapi.alipay.com/gateway.do";
}

async function callAlipay<T extends Record<string, unknown>>(method: string, bizContent: Record<string, unknown>, extraParams: Record<string, string> = {}): Promise<T> {
  const config = getAlipayConfig();
  if (!config.enabled || !config.appId || !config.privateKey || !config.alipayPublicKey) {
    throw Object.assign(new Error("支付宝当面付尚未配置或未开启"), { status: 400 });
  }
  const params: Record<string, string> = {
    app_id: config.appId,
    method,
    format: "JSON",
    charset: "utf-8",
    sign_type: "RSA2",
    timestamp: alipayTimestamp(),
    version: "1.0",
    biz_content: JSON.stringify(bizContent),
    ...extraParams,
  };
  params.sign = signAlipayParams(params, config.privateKey);
  const body = new URLSearchParams(params).toString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${gatewayUrl(config.sandbox)}?charset=utf-8`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
      body,
      signal: controller.signal,
    });
    if (!response.ok) throw Object.assign(new Error(`支付宝网关响应异常（HTTP ${response.status}）`), { status: 502 });
    const data = await response.json() as Record<string, unknown>;
    const responseKey = `${method.replaceAll(".", "_")}_response`;
    const payload = data[responseKey] as (T & { code?: string; msg?: string; sub_code?: string; sub_msg?: string }) | undefined;
    if (!payload) throw Object.assign(new Error("支付宝响应格式不正确"), { status: 502 });
    if (payload.code !== "10000") {
      throw Object.assign(new Error(payload.sub_msg || payload.msg || "支付宝接口调用失败"), { status: 502 });
    }
    return payload;
  } finally {
    clearTimeout(timer);
  }
}

export async function precreateAlipayOrder(input: { outTradeNo: string; totalAmount: string; subject: string }) {
  const config = getAlipayConfig();
  const notifyUrl = config.notifyBaseUrl ? `${config.notifyBaseUrl}/api/multiTenant/payment/alipay/notify` : "";
  const result = await callAlipay<{ qr_code?: string; out_trade_no?: string }>(
    "alipay.trade.precreate",
    {
      out_trade_no: input.outTradeNo,
      total_amount: Number(input.totalAmount).toFixed(2),
      subject: input.subject,
      timeout_express: "30m",
    },
    notifyUrl ? { notify_url: notifyUrl } : {},
  );
  if (!result.qr_code) throw Object.assign(new Error("支付宝未返回收款二维码链接"), { status: 502 });
  return { qrCode: result.qr_code };
}

export async function queryAlipayOrder(outTradeNo: string) {
  const result = await callAlipay<{
    trade_status?: string;
    trade_no?: string;
    total_amount?: string;
    buyer_pay_amount?: string;
    receipt_amount?: string;
  }>("alipay.trade.query", { out_trade_no: outTradeNo });
  return {
    tradeStatus: result.trade_status ?? "",
    tradeNo: result.trade_no ?? "",
    totalAmount: result.total_amount ?? "",
    receiptAmount: result.receipt_amount ?? result.total_amount ?? "",
  };
}
