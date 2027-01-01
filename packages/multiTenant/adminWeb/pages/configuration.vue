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
        <el-form-item label="收款提醒 Webhook（可选：飞书 / 钉钉 / 企业微信 / Bark）" for="siteWebhookUrl">
          <el-input id="siteWebhookUrl" v-model="siteForm.notifyWebhookUrl" dir="ltr" placeholder="用户点击「我已付款」后立即推送到你的手机" :maxlength="1024" />
        </el-form-item>
        <div class="siteActions">
          <el-button type="primary" nativeType="submit" :loading="siteSaving" :disabled="siteLoading || siteSaving">保存站点设置</el-button>
          <el-button v-if="siteForm.notifyWebhookUrl.trim()" :loading="testingNotify" :disabled="siteSaving || testingNotify" @click="testWebhook">发送测试通知</el-button>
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

type SiteConfig = { githubUrl: string; qqContact: string; qqLabel: string; qqNotice: string; notifyWebhookUrl: string };
const props = defineProps<{ enabled: boolean; saving: boolean; registrationEnabled: boolean; registrationSaving: boolean; creationUrl: string; request?: AdminRequest; onSessionExpired?: () => void }>();
const emit = defineEmits<{ changeEnabled: [enabled: boolean]; changeRegistration: [enabled: boolean]; openCreation: [] }>();
const siteForm = ref<SiteConfig>({ githubUrl: "", qqContact: "", qqLabel: "QQ 联系方式", qqNotice: "", notifyWebhookUrl: "" });
const siteLoading = ref(false);
const siteSaving = ref(false);
const testingNotify = ref(false);
const siteError = ref("");
const controller = new AbortController();
const accessPort = computed(() => {
  try {
    const url = new URL(props.creationUrl);
    return url.port || (url.protocol === "https:" ? "443" : "80");
  } catch { return "10888"; }
});

async function loadSiteConfig() {
  if (!props.request) return;
  siteLoading.value = true;
  siteError.value = "";
  try {
    siteForm.value = await props.request<SiteConfig>({ method: "GET", url: "/api/multiTenant/siteConfig/get", signal: controller.signal });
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
    siteForm.value = await props.request<SiteConfig>({
      method: "PUT", url: "/api/multiTenant/siteConfig/save",
      data: {
        githubUrl: siteForm.value.githubUrl.trim(),
        qqContact: siteForm.value.qqContact.trim(),
        qqLabel: siteForm.value.qqLabel.trim() || "QQ 联系方式",
        qqNotice: siteForm.value.qqNotice.trim(),
        notifyWebhookUrl: siteForm.value.notifyWebhookUrl.trim(),
      },
      signal: controller.signal,
    });
    ElMessage.success("站点设置已保存");
  } catch (cause) {
    if ((cause as { status?: number })?.status === 401) props.onSessionExpired?.();
    else if (!controller.signal.aborted) siteError.value = cause instanceof Error ? cause.message : "保存站点设置失败";
  } finally {
    siteSaving.value = false;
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
      method: "POST", url: "/api/multiTenant/siteConfig/testNotify", signal: controller.signal,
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
