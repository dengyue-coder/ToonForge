import { existsSync, mkdirSync, readFileSync, writeAtomicSync } from "@toonforge/file";
import { resolve } from "node:path";
import { z } from "zod";

export const siteConfigSchema = z.strictObject({
  githubUrl: z.string().trim().max(512).refine(value => !value || /^https:\/\/[^\s]+$/.test(value), "GitHub 仓库地址须以 https:// 开头"),
  qqContact: z.string().trim().max(64),
  qqLabel: z.string().trim().min(1).max(64),
  qqNotice: z.string().trim().max(512),
  notifyWebhookUrl: z.string().trim().max(1024).refine(value => !value || /^https?:\/\/[^\s]+$/.test(value), "Webhook 地址须以 http:// 或 https:// 开头"),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type PublicSiteConfig = Omit<SiteConfig, "notifyWebhookUrl">;

const defaultSiteConfig: SiteConfig = {
  githubUrl: "",
  qqContact: "",
  qqLabel: "QQ 联系方式",
  qqNotice: "充值咨询、问题反馈或合作交流，请添加 QQ 联系管理员。",
  notifyWebhookUrl: "",
};

function dataDirectory() {
  return process.env.TOONFLOW_DATA_DIR ? resolve(process.env.TOONFLOW_DATA_DIR) : resolve(process.cwd(), "data");
}

function configPath() {
  return resolve(dataDirectory(), "siteConfig.json");
}

export function getSiteConfig(): SiteConfig {
  const path = configPath();
  if (!existsSync(path)) return { ...defaultSiteConfig };
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<SiteConfig>;
    return siteConfigSchema.parse({ ...defaultSiteConfig, ...parsed });
  } catch {
    return { ...defaultSiteConfig };
  }
}

export function getPublicSiteConfig(): PublicSiteConfig {
  const { notifyWebhookUrl: _ignored, ...publicConfig } = getSiteConfig();
  return publicConfig;
}

export function saveSiteConfig(input: SiteConfig): SiteConfig {
  const validated = siteConfigSchema.parse(input);
  mkdirSync(dataDirectory(), { recursive: true });
  writeAtomicSync(configPath(), JSON.stringify(validated, null, 2));
  return validated;
}

export async function sendRechargeWebhookNotice(title: string, text: string) {
  const url = getSiteConfig().notifyWebhookUrl;
  if (!url) return { sent: false, reason: "未配置 Webhook" };
  // 兼容飞书、钉钉、企业微信、Bark 与通用 JSON Webhook
  const payload = {
    msg_type: "text",
    msgtype: "text",
    title,
    body: text,
    content: { text: `${title}\n${text}` },
    text: { content: `${title}\n${text}` },
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    return { sent: response.ok, status: response.status };
  } catch (error) {
    return { sent: false, reason: error instanceof Error ? error.message : "推送失败" };
  } finally {
    clearTimeout(timer);
  }
}
