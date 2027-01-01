<template>
  <article class="configurationPage">
    <header class="pageHeading">
      <h1>{{ translate("系统配置") }}</h1>
      <p>{{ translate("管理当前服务的访问方式与创作入口。") }}</p>
    </header>

    <section class="serviceSection" aria-labelledby="configurationServiceTitle">
      <h2 id="configurationServiceTitle">{{ translate("多租户服务") }}</h2>
      <div class="settingRow" :aria-busy="saving">
        <div class="settingText">
          <label for="configurationMultiTenantEnabled">{{ translate("开启多租户") }}</label>
          <p id="configurationEnabledDescription">{{ translate("开启后，用户登录后即可访问创作 Web。") }}</p>
        </div>
        <el-switch id="configurationMultiTenantEnabled" :modelValue="enabled" :loading="saving" :disabled="saving || registrationSaving" :aria-label="translate('开启多租户')" aria-describedby="configurationEnabledDescription" @change="changeEnabled" />
      </div>
      <p class="preservationNote">{{ translate("关闭服务不会删除账号、项目或设置。") }}</p>
      <div class="settingRow" :aria-busy="registrationSaving">
        <div class="settingText">
          <label for="configurationRegistrationEnabled">{{ translate("允许注册") }}</label>
          <p id="configurationRegistrationDescription">{{ translate("关闭后，新用户需由管理员创建账号，已有账号仍可登录。") }}</p>
        </div>
        <el-switch id="configurationRegistrationEnabled" :modelValue="registrationEnabled" :loading="registrationSaving" :disabled="saving || registrationSaving" :aria-label="translate('允许注册')" aria-describedby="configurationRegistrationDescription" @change="changeRegistration" />
      </div>
    </section>

    <section class="siteSection" aria-labelledby="configurationSiteTitle">
      <h2 id="configurationSiteTitle">站点信息与收款通知</h2>
      <p class="sectionHint">配置用户端「关于」页显示的 GitHub 仓库与 QQ 联系方式，以及收到用户付款凭证时的手机推送通知。</p>
      <el-alert v-if="siteError" class="siteAlert" :title="siteError" type="error" :closable="false" showIcon />
      <el-form class="siteForm" labelPosition="top" :disabled="siteLoading || siteSaving" @submit.prevent="saveSite">
        <el-form-item label="GitHub 仓库地址（留空则隐藏）" for="siteGithubUrl">
          <el-input id="siteGithubUrl" v-model="siteForm.githubUrl" dir="ltr" placeholder="https://github.com/你的用户名/ToonForge" :maxlength="512" />
        </el-form-item>
        <div class="siteGrid">
          <el-form-item label="联系标题" for="siteQqLabel">
            <el-input id="siteQqLabel" v-model="siteForm.qqLabel" placeholder="QQ 联系方式" :maxlength="64" />
          </el-form-item>
          <el-form-item label="QQ 号 / QQ 群号" for="siteQqContact">
            <el-input id="siteQqContact" v-model="siteForm.qqContact" dir="ltr" placeholder="例如 123456789" :maxlength="64" />
          </el-form-item>
        </div>
        <el-form-item label="联系提示说明" for="siteQqNotice">
          <el-input id="siteQqNotice" v-model="siteForm.qqNotice" placeholder="充值咨询、问题反馈或合作交流，请添加 QQ 联系管理员。" :maxlength="512" />
        </el-form-item>

        <div class="notifyDivider">
          <div class="notifyHeader">
            <div>
              <h3>邮箱充值提醒（SMTP）</h3>
              <p class="subHint">当有用户创建充值订单、提交付款凭证或支付宝自动到账时，自动发邮件提醒你（QQ 邮箱绑定微信可直接在微信收到提醒）。</p>
            </div>
            <el-switch v-model="siteForm.emailNotifyEnabled" activeText="开启邮箱提醒" />
          </div>
          <div class="presetButtons">
            <el-button size="small" plain @click="applySmtpPreset('qq')">一键填 QQ 邮箱</el-button>
            <el-button size="small" plain @click="applySmtpPreset('163')">一键填 163 邮箱</el-button>
          </div>
          <div class="siteGrid">
            <el-form-item label="SMTP 服务器" for="siteSmtpHost">
              <el-input id="siteSmtpHost" v-model="siteForm.smtpHost" dir="ltr" placeholder="例如 smtp.qq.com" :maxlength="255" />
            </el-form-item>
            <el-form-item label="SMTP 端口（SSL 常用 465）" for="siteSmtpPort">
              <el-input id="siteSmtpPort" v-model.number="siteForm.smtpPort" type="number" dir="ltr" placeholder="465" />
            </el-form-item>
          </div>
          <div class="siteGrid">
            <el-form-item label="发件邮箱账号" for="siteSmtpUser">
              <el-input id="siteSmtpUser" v-model="siteForm.smtpUser" dir="ltr" placeholder="例如 123456789@qq.com" :maxlength="255" />
            </el-form-item>
            <el-form-item :label="hasSmtpPass ? '邮箱 SMTP 授权码（已保存，留空表示不修改）' : '邮箱 SMTP 授权码'" for="siteSmtpPass">
              <el-input id="siteSmtpPass" v-model="siteForm.smtpPass" type="password" showPassword dir="ltr" placeholder="QQ邮箱请在网页版 设置->账号->开启POP3/SMTP 获取16位授权码" :maxlength="512" />
            </el-form-item>
          </div>
          <el-form-item label="接收提醒的邮箱（留空则默认发给上面的发件邮箱）" for="siteNotifyEmail">
            <el-input id="siteNotifyEmail" v-model="siteForm.notifyEmail" dir="ltr" placeholder="例如 123456789@qq.com" :maxlength="255" />
          </el-form-item>
        </div>

        <el-form-item label="桌面客户端下载地址（填写后网页版自动显示「下载客户端」按钮）" for="siteDesktopDownloadUrl">
          <el-input id="siteDesktopDownloadUrl" v-model="siteForm.desktopDownloadUrl" dir="ltr" placeholder="例如 GitHub Releases 的 .exe 链接或 /downloads/ToonForge-Setup.exe" :maxlength="1024" />
        </el-form-item>

        <div class="notifyDivider">
          <div class="notifyHeader">
            <div>
              <h3>云端媒体保留策略（自动清理省硬盘）</h3>
              <p class="subHint">每天自动清理普通用户云端工作区中超过保留天数的图片、视频、音频文件；账号、余额、订单记录以及剧本/画布文件始终保留。</p>
            </div>
            <el-switch v-model="siteForm.mediaRetentionEnabled" activeText="开启自动清理" />
          </div>
          <div class="retentionRow">
            <el-form-item class="retentionDaysField" label="媒体文件保留天数" for="siteRetentionDays">
              <el-input id="siteRetentionDays" v-model.number="siteForm.mediaRetentionDays" type="number" :min="1" :max="365" :disabled="!siteForm.mediaRetentionEnabled" />
            </el-form-item>
            <el-button :loading="cleaningMedia" :disabled="siteSaving || cleaningMedia" @click="runCleanMedia">立即清理一次</el-button>
          </div>
        </div>

        <el-form-item label="收款提醒 Webhook（可选：飞书 / 钉钉 / 企业微信 / Bark）" for="siteWebhookUrl">
          <el-input id="siteWebhookUrl" v-model="siteForm.notifyWebhookUrl" dir="ltr" placeholder="可选，与邮箱提醒同时生效" :maxlength="1024" />
        </el-form-item>
        <div class="siteActions">
          <el-button type="primary" nativeType="submit" :loading="siteSaving" :disabled="siteLoading || siteSaving">保存站点设置</el-button>
          <el-button v-if="siteForm.emailNotifyEnabled" :loading="testingEmail" :disabled="siteSaving || testingEmail" @click="testEmail">发送测试邮件</el-button>
          <el-button v-if="siteForm.notifyWebhookUrl.trim()" :loading="testingNotify" :disabled="siteSaving || testingNotify" @click="testWebhook">测试 Webhook</el-button>
        </div>
      </el-form>
    </section>

    <section class="accessSection" aria-labelledby="configurationAccessTitle">
      <h2 id="configurationAccessTitle">{{ translate("创作入口") }}</h2>
      <dl class="accessList">
        <div class="accessRow">
          <dt>{{ translate("访问端口") }}</dt>
          <dd><code>{{ accessPort }}</code></dd>
        </div>
        <div v-if="creationUrl" class="accessRow">
          <dt>{{ translate("连接地址") }}</dt>
          <dd><code dir="ltr">{{ creationUrl }}</code></dd>
        </div>
      </dl>
    </section>
  </article>
</template>

<script setup lang="ts">
import { translate } from "@toonforge/i18n/vue";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ElAlert, ElButton, ElForm, ElFormItem, ElInput, ElMessage, ElSwitch } from "element-plus";
import type { AdminRequest } from "../types";
import "element-plus/es/components/alert/style/css";
import "element-plus/es/components/button/style/css";
import "element-plus/es/components/form/style/css";
import "element-plus/es/components/form-item/style/css";
import "element-plus/es/components/input/style/css";
import "element-plus/es/components/message/style/css";
import "element-plus/es/components/switch/style/css";

type AdminSiteConfig = {
  githubUrl: string;
  qqContact: string;
  qqLabel: string;
  qqNotice: string;
  notifyWebhookUrl: string;
  emailNotifyEnabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  notifyEmail: string;
  hasSmtpPass: boolean;
  mediaRetentionEnabled: boolean;
  mediaRetentionDays: number;
  desktopDownloadUrl: string;
};
const props = defineProps<{ enabled: boolean; saving: boolean; registrationEnabled: boolean; registrationSaving: boolean; creationUrl: string; request?: AdminRequest; onSessionExpired?: () => void }>();
const emit = defineEmits<{ changeEnabled: [enabled: boolean]; changeRegistration: [enabled: boolean]; openCreation: [] }>();
const siteForm = ref({
  githubUrl: "",
  qqContact: "",
  qqLabel: "QQ 联系方式",
  qqNotice: "",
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
});
const hasSmtpPass = ref(false);
const siteLoading = ref(false);
const siteSaving = ref(false);
const testingEmail = ref(false);
const testingNotify = ref(false);
const cleaningMedia = ref(false);
const siteError = ref("");
const controller = new AbortController();
const accessPort = computed(() => {
  try {
    const url = new URL(props.creationUrl);
    return url.port || (url.protocol === "https:" ? "443" : "80");
  } catch { return "10888"; }
});

function applySmtpPreset(kind: "qq" | "163") {
  siteForm.value.smtpHost = kind === "qq" ? "smtp.qq.com" : "smtp.163.com";
  siteForm.value.smtpPort = 465;
}

function applyAdminSiteConfig(result: AdminSiteConfig) {
  siteForm.value.githubUrl = result.githubUrl;
  siteForm.value.qqContact = result.qqContact;
  siteForm.value.qqLabel = result.qqLabel;
  siteForm.value.qqNotice = result.qqNotice;
  siteForm.value.notifyWebhookUrl = result.notifyWebhookUrl;
  siteForm.value.emailNotifyEnabled = result.emailNotifyEnabled;
  siteForm.value.smtpHost = result.smtpHost || "smtp.qq.com";
  siteForm.value.smtpPort = result.smtpPort || 465;
  siteForm.value.smtpUser = result.smtpUser;
  siteForm.value.smtpPass = "";
  siteForm.value.notifyEmail = result.notifyEmail;
  siteForm.value.mediaRetentionEnabled = result.mediaRetentionEnabled ?? true;
  siteForm.value.mediaRetentionDays = result.mediaRetentionDays ?? 7;
  siteForm.value.desktopDownloadUrl = result.desktopDownloadUrl ?? "";
  hasSmtpPass.value = result.hasSmtpPass;
}

async function loadSiteConfig() {
  if (!props.request) return;
  siteLoading.value = true;
  siteError.value = "";
  try {
    applyAdminSiteConfig(await props.request<AdminSiteConfig>({ method: "GET", url: "/api/multiTenant/siteConfig/get", signal: controller.signal }));
  } catch (cause) {
    if ((cause as { status?: number })?.status === 401) props.onSessionExpired?.();
    else if (!controller.signal.aborted) siteError.value = cause instanceof Error ? cause.message : "读取站点设置失败";
  } finally {
    siteLoading.value = false;
  }
}

async function saveSite() {
  if (!props.request || siteSaving.value) return;
  siteSaving.value = true;
  siteError.value = "";
  try {
    const port = Number(siteForm.value.smtpPort);
    const saved = await props.request<AdminSiteConfig>({
      method: "PUT", url: "/api/multiTenant/siteConfig/save",
      data: {
        githubUrl: siteForm.value.githubUrl.trim(),
        qqContact: siteForm.value.qqContact.trim(),
        qqLabel: siteForm.value.qqLabel.trim() || "QQ 联系方式",
        qqNotice: siteForm.value.qqNotice.trim(),
        notifyWebhookUrl: siteForm.value.notifyWebhookUrl.trim(),
        emailNotifyEnabled: siteForm.value.emailNotifyEnabled,
        smtpHost: siteForm.value.smtpHost.trim(),
        smtpPort: Number.isInteger(port) && port >= 1 && port <= 65535 ? port : 465,
        smtpUser: siteForm.value.smtpUser.trim(),
        ...(siteForm.value.smtpPass.trim() ? { smtpPass: siteForm.value.smtpPass.trim() } : {}),
        notifyEmail: siteForm.value.notifyEmail.trim(),
        mediaRetentionEnabled: siteForm.value.mediaRetentionEnabled,
        mediaRetentionDays: Math.min(365, Math.max(1, Math.round(Number(siteForm.value.mediaRetentionDays) || 7))),
        desktopDownloadUrl: siteForm.value.desktopDownloadUrl.trim(),
      },
      signal: controller.signal,
    });
    applyAdminSiteConfig(saved);
    ElMessage.success("站点设置已保存");
  } catch (cause) {
    if ((cause as { status?: number })?.status === 401) props.onSessionExpired?.();
    else if (!controller.signal.aborted) siteError.value = cause instanceof Error ? cause.message : "保存站点设置失败";
  } finally {
    siteSaving.value = false;
  }
}

async function testEmail() {
  if (!props.request || testingEmail.value) return;
  testingEmail.value = true;
  siteError.value = "";
  try {
    await saveSite();
    if (siteError.value) return;
    const result = await props.request<{ sent: boolean; to?: string; reason?: string }>({
      method: "POST", url: "/api/multiTenant/siteConfig/testNotify", data: { channel: "email" }, signal: controller.signal,
    });
    if (result.sent) ElMessage.success(`测试邮件已发送到 ${result.to || "你的邮箱"}，请查收`);
    else siteError.value = `测试邮件发送失败：${result.reason || "请检查 SMTP 服务器、账号与授权码"}`;
  } catch (cause) {
    if ((cause as { status?: number })?.status === 401) props.onSessionExpired?.();
    else if (!controller.signal.aborted) siteError.value = cause instanceof Error ? cause.message : "发送测试邮件失败";
  } finally {
    testingEmail.value = false;
  }
}

async function runCleanMedia() {
  if (!props.request || cleaningMedia.value) return;
  cleaningMedia.value = true;
  siteError.value = "";
  try {
    await saveSite();
    if (siteError.value) return;
    const result = await props.request<{ deletedFiles: number; freedBytes: number; retentionDays: number }>({
      method: "POST", url: "/api/multiTenant/siteConfig/cleanMedia", signal: controller.signal,
    });
    const freedMb = (result.freedBytes / 1024 / 1024).toFixed(2);
    ElMessage.success(`清理完成（保留 ${result.retentionDays} 天）：删除 ${result.deletedFiles} 个过期媒体文件，释放 ${freedMb} MB`);
  } catch (cause) {
    if ((cause as { status?: number })?.status === 401) props.onSessionExpired?.();
    else if (!controller.signal.aborted) siteError.value = cause instanceof Error ? cause.message : "清理失败";
  } finally {
    cleaningMedia.value = false;
  }
}

async function testWebhook() {
  if (!props.request || testingNotify.value) return;
  testingNotify.value = true;
  siteError.value = "";
  try {
    await saveSite();
    if (siteError.value) return;
    const result = await props.request<{ sent: boolean; status?: number; reason?: string }>({
      method: "POST", url: "/api/multiTenant/siteConfig/testNotify", data: { channel: "webhook" }, signal: controller.signal,
    });
    if (result.sent) ElMessage.success("测试通知发送成功，请查看手机消息");
    else siteError.value = `测试通知失败：${result.reason || `HTTP ${result.status ?? "未知错误"}`}`;
  } catch (cause) {
    if ((cause as { status?: number })?.status === 401) props.onSessionExpired?.();
    else if (!controller.signal.aborted) siteError.value = cause instanceof Error ? cause.message : "发送测试通知失败";
  } finally {
    testingNotify.value = false;
  }
}

onMounted(() => void loadSiteConfig());
onBeforeUnmount(() => controller.abort());

function changeEnabled(value: boolean | string | number) {
  if (!props.saving && !props.registrationSaving && typeof value === "boolean" && value !== props.enabled) emit("changeEnabled", value);
}

function changeRegistration(value: boolean | string | number) {
  if (!props.saving && !props.registrationSaving && typeof value === "boolean" && value !== props.registrationEnabled) emit("changeRegistration", value);
}
</script>

<style lang="scss" scoped>
.configurationPage {
  width: 100%;
  min-width: 0;
  color: var(--el-text-color-primary);

  h1, h2, p, dl, dd { margin: 0; }

  .pageHeading {
    margin-bottom: 8px;

    h1 { font-size: 26px; font-weight: 600; line-height: 1.4; letter-spacing: -0.02em; }
    p { margin-top: 8px; color: var(--el-text-color-regular); font-size: 14px; line-height: 1.7; }
  }

  .serviceSection,
  .siteSection,
  .accessSection {
    padding: 28px 0;

    h2 { font-size: 16px; font-weight: 600; line-height: 1.6; }
  }

  .siteSection {
    border-bottom: 1px solid var(--el-border-color-lighter);
    .sectionHint { margin-top: 6px; color: var(--el-text-color-regular); font-size: 13px; line-height: 1.6; }
    .siteAlert { margin-top: 14px; }
    .siteForm { margin-top: 18px; max-width: 680px; }
    .siteGrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
    .notifyDivider {
      margin: 18px 0;
      padding: 16px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: var(--el-border-radius-base);
      background: var(--el-fill-color-lighter);
      .notifyHeader { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; h3 { margin: 0; font-size: 14px; font-weight: 600; } .subHint { margin: 4px 0 0; color: var(--el-text-color-regular); font-size: 12px; line-height: 1.6; } }
      .presetButtons { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
      .retentionRow { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; .retentionDaysField { width: 180px; margin-bottom: 0; } }
    }
    .siteActions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
  }

  .serviceSection {
    border-bottom: 1px solid var(--el-border-color-lighter);

    .settingRow {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 32px;
      padding: 24px 0 12px;

      .settingText {
        min-width: 0;

        label { font-size: 14px; font-weight: 500; line-height: 1.6; overflow-wrap: anywhere; }
        p { max-width: 72ch; margin-top: 6px; color: var(--el-text-color-regular); font-size: 14px; line-height: 1.7; }
      }

      .el-switch { flex-shrink: 0; }
    }

    .preservationNote { max-width: 72ch; color: var(--el-text-color-regular); font-size: 13px; line-height: 1.7; }
  }

  .accessSection {
    .accessList {
      margin-top: 8px;

      .accessRow {
        display: grid;
        grid-template-columns: 140px minmax(0, 1fr);
        gap: 24px;
        padding: 18px 0;
        border-bottom: 1px solid var(--el-border-color-lighter);
        font-size: 14px;
        line-height: 1.7;

        &:last-child { border-bottom: 0; }
        dt { font-weight: 500; }
        dd { min-width: 0; }
        code { font-family: var(--el-font-family-monospace, ui-monospace, monospace); font-size: 13px; overflow-wrap: anywhere; user-select: all; }
      }
    }
  }

  @media (max-width: 600px) {
    .pageHeading h1 { font-size: 24px; }
    .serviceSection .settingRow { gap: 20px; }
    .accessSection .accessList .accessRow { grid-template-columns: minmax(0, 1fr); gap: 6px; }
  }
}
</style>
