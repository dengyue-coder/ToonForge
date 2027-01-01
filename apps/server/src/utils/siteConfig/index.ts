import { existsSync, mkdirSync, readFileSync, writeAtomicSync } from "@toonforge/file";
import { resolve } from "node:path";
import { z } from "zod";
import { sendSmtpMail } from "./smtp";

export const siteConfigSaveSchema = z.strictObject({
  githubUrl: z.string().trim().max(512).refine(value => !value || /^https:\/\/[^\s]+$/.test(value), "GitHub 仓库地址须以 https:// 开头"),
  qqContact: z.string().trim().max(64),
  qqLabel: z.string().trim().min(1).max(64),
  qqNotice: z.string().trim().max(512),
  notifyWebhookUrl: z.string().trim().max(1024).refine(value => !value || /^https?:\/\/[^\s]+$/.test(value), "Webhook 地址须以 http:// 或 https:// 开头"),
  emailNotifyEnabled: z.boolean().default(false),
  smtpHost: z.string().trim().max(255).default(""),
  smtpPort: z.number().int().min(1).max(65535).default(465),
  smtpUser: z.string().trim().max(255).default(""),
  smtpPass: z.string().trim().max(512).optional(),
  notifyEmail: z.string().trim().max(255).default(""),
  mediaRetentionEnabled: z.boolean().default(true),
  mediaRetentionDays: z.number().int().min(1).max(365).default(7),
  desktopDownloadUrl: z.string().trim().max(1024).refine(value => !value || /^(?:https?:\/\/|\/)[^\s]+$/.test(value), "客户端下载地址须为有效 URL 或站内路径").default(""),
});

export type StoredSiteConfig = {
  githubUrl: string;
  qqContact: string;
  qqLabel: string;
  qqNotice: string;
  notifyWebhookUrl: string;
  emailNotifyEnabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  notifyEmail: string;
  mediaRetentionEnabled: boolean;
  mediaRetentionDays: number;
  desktopDownloadUrl: string;
};

export type AdminSiteConfig = Omit<StoredSiteConfig, "smtpPass"> & { hasSmtpPass: boolean };
export type PublicSiteConfig = Pick<StoredSiteConfig, "githubUrl" | "qqContact" | "qqLabel" | "qqNotice" | "mediaRetentionEnabled" | "mediaRetentionDays" | "desktopDownloadUrl">;

const defaultSiteConfig: StoredSiteConfig = {
  githubUrl: "",
  qqContact: "",
  qqLabel: "QQ 联系方式",
  qqNotice: "充值咨询、问题反馈或合作交流，请添加 QQ 联系管理员。",
  notifyWebhookUrl: "",
  emailNotifyEnabled: false,
  smtpHost: "smtp.qq.com",
  smtpPort: 465,
  smtpUser: "",
  smtpPass: "",
  notifyEmail: "",
  mediaRetentionEnabled: true,
  mediaRetentionDays: 7,
  desktopDownloadUrl: "",
};

function dataDirectory() {
  return process.env.TOONFLOW_DATA_DIR ? resolve(process.env.TOONFLOW_DATA_DIR) : resolve(process.cwd(), "data");
}

function configPath() {
  return resolve(dataDirectory(), "siteConfig.json");
}

export function getStoredSiteConfig(): StoredSiteConfig {
  const path = configPath();
  if (!existsSync(path)) return { ...defaultSiteConfig };
  try {
    const raw = JSON.parse(readFileSync(path, "utf8")) as Partial<StoredSiteConfig>;
    return {
      githubUrl: typeof raw.githubUrl === "string" ? raw.githubUrl.trim() : "",
      qqContact: typeof raw.qqContact === "string" ? raw.qqContact.trim() : "",
      qqLabel: typeof raw.qqLabel === "string" && raw.qqLabel.trim() ? raw.qqLabel.trim() : defaultSiteConfig.qqLabel,
      qqNotice: typeof raw.qqNotice === "string" ? raw.qqNotice.trim() : defaultSiteConfig.qqNotice,
      notifyWebhookUrl: typeof raw.notifyWebhookUrl === "string" ? raw.notifyWebhookUrl.trim() : "",
      emailNotifyEnabled: raw.emailNotifyEnabled === true,
      smtpHost: typeof raw.smtpHost === "string" ? raw.smtpHost.trim() : defaultSiteConfig.smtpHost,
      smtpPort: typeof raw.smtpPort === "number" && Number.isInteger(raw.smtpPort) && raw.smtpPort >= 1 && raw.smtpPort <= 65535 ? raw.smtpPort : 465,
      smtpUser: typeof raw.smtpUser === "string" ? raw.smtpUser.trim() : "",
      smtpPass: typeof raw.smtpPass === "string" ? raw.smtpPass.trim() : "",
      notifyEmail: typeof raw.notifyEmail === "string" ? raw.notifyEmail.trim() : "",
      mediaRetentionEnabled: raw.mediaRetentionEnabled !== undefined ? raw.mediaRetentionEnabled === true : true,
      mediaRetentionDays: typeof raw.mediaRetentionDays === "number" && Number.isInteger(raw.mediaRetentionDays) && raw.mediaRetentionDays >= 1 && raw.mediaRetentionDays <= 365 ? raw.mediaRetentionDays : 7,
      desktopDownloadUrl: typeof raw.desktopDownloadUrl === "string" ? raw.desktopDownloadUrl.trim() : "",
    };
  } catch {
    return { ...defaultSiteConfig };
  }
}

export function getSiteConfig(): AdminSiteConfig {
  const { smtpPass, ...rest } = getStoredSiteConfig();
  return { ...rest, hasSmtpPass: smtpPass.length > 0 };
}

export function getPublicSiteConfig(): PublicSiteConfig {
  const { githubUrl, qqContact, qqLabel, qqNotice, mediaRetentionEnabled, mediaRetentionDays, desktopDownloadUrl } = getStoredSiteConfig();
  return { githubUrl, qqContact, qqLabel, qqNotice, mediaRetentionEnabled, mediaRetentionDays, desktopDownloadUrl };
}

export function saveSiteConfig(input: z.infer<typeof siteConfigSaveSchema>): AdminSiteConfig {
  const parsed = siteConfigSaveSchema.parse(input);
  const current = getStoredSiteConfig();
  const next: StoredSiteConfig = {
    githubUrl: parsed.githubUrl,
    qqContact: parsed.qqContact,
    qqLabel: parsed.qqLabel,
    qqNotice: parsed.qqNotice,
    notifyWebhookUrl: parsed.notifyWebhookUrl,
    emailNotifyEnabled: parsed.emailNotifyEnabled,
    smtpHost: parsed.smtpHost,
    smtpPort: parsed.smtpPort,
    smtpUser: parsed.smtpUser,
    smtpPass: parsed.smtpPass !== undefined && parsed.smtpPass.length > 0 ? parsed.smtpPass : current.smtpPass,
    notifyEmail: parsed.notifyEmail,
    mediaRetentionEnabled: parsed.mediaRetentionEnabled,
    mediaRetentionDays: parsed.mediaRetentionDays,
    desktopDownloadUrl: parsed.desktopDownloadUrl,
  };
  if (next.emailNotifyEnabled) {
    if (!next.smtpHost || !next.smtpUser || !next.smtpPass) {
      throw Object.assign(new Error("启用邮箱提醒前，请先填写 SMTP 服务器、发件邮箱和授权码"), { status: 400 });
    }
    const targetEmail = next.notifyEmail || next.smtpUser;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.smtpUser) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      throw Object.assign(new Error("请输入正确的邮箱地址格式"), { status: 400 });
    }
  }
  mkdirSync(dataDirectory(), { recursive: true });
  writeAtomicSync(configPath(), JSON.stringify(next, null, 2), { mode: 0o600 });
  return getSiteConfig();
}

export async function sendRechargeWebhookNotice(title: string, text: string) {
  const url = getStoredSiteConfig().notifyWebhookUrl;
  if (!url) return { sent: false, reason: "未配置 Webhook" };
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

export async function sendRechargeEmailNotice(subject: string, text: string) {
  const config = getStoredSiteConfig();
  if (!config.emailNotifyEnabled || !config.smtpHost || !config.smtpUser || !config.smtpPass) {
    return { sent: false, reason: "未启用或未配置邮箱提醒" };
  }
  const to = config.notifyEmail || config.smtpUser;
  try {
    await sendSmtpMail({
      host: config.smtpHost,
      port: config.smtpPort,
      user: config.smtpUser,
      pass: config.smtpPass,
      to,
      subject,
      text,
    });
    return { sent: true, to };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "邮件发送失败";
    console.error("[充值邮件提醒失败]:", reason);
    return { sent: false, reason };
  }
}

export async function sendRechargeNotifications(title: string, text: string) {
  const [email, webhook] = await Promise.all([
    sendRechargeEmailNotice(title, text),
    sendRechargeWebhookNotice(title, text),
  ]);
  return { email, webhook };
}
