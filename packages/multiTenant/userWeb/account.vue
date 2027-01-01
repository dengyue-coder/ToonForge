<template>
  <div class="account">
    <div class="identityRow">
      <span class="accountAvatar" aria-hidden="true">{{ Array.from(userName.trim())[0]?.toUpperCase() }}</span>
      <p class="userName">{{ userName }}</p>
    </div>
    <section v-if="role === 'user'" class="billingSection" aria-labelledby="accountBalanceTitle" :aria-busy="balanceLoading">
      <header class="sectionHeader">
        <h3 id="accountBalanceTitle">{{ translate("余额") }}</h3>
        <el-button :loading="balanceLoading" :disabled="busy || balanceLoading" @click="loadBalance">{{ translate("刷新") }}</el-button>
      </header>
      <el-alert v-if="balanceError" :title="balanceError" type="error" :closable="false" showIcon />
      <el-skeleton v-if="balanceLoading && !balance" :rows="4" animated />
      <template v-if="balance">
        <div class="walletList">
          <section v-for="wallet in balance.wallets" :key="wallet.currency" class="walletRow" :aria-label="wallet.currency">
            <h4>{{ wallet.currency }}</h4>
            <dl>
              <div><dt>{{ translate("余额") }}</dt><dd>{{ wallet.balance }}</dd></div>
              <div><dt>{{ translate("已预占") }}</dt><dd>{{ wallet.reserved }}</dd></div>
              <div><dt>{{ translate("可用余额") }}</dt><dd>{{ wallet.available }}</dd></div>
            </dl>
          </section>
        </div>
        <section class="rechargeSection" aria-labelledby="accountRechargeTitle">
          <header class="sectionHeader">
            <h3 id="accountRechargeTitle">充值余额</h3>
            <el-button :loading="rechargeLoading" :disabled="busy || rechargeLoading" @click="loadRechargeData">刷新订单</el-button>
          </header>
          <el-alert v-if="rechargeError" :title="rechargeError" type="error" :closable="false" showIcon />
          <div v-if="rechargeConfig && !rechargeConfig.receivers.wechat && !rechargeConfig.receivers.alipay" class="emptyText">
            管理员暂未配置微信或支付宝收款码，请联系管理员充值。
          </div>
          <template v-else-if="rechargeConfig">
            <div class="presetRow">
              <el-button v-for="preset in rechargeConfig.presets" :key="preset" :type="rechargeAmount === preset ? 'primary' : 'default'" plain @click="rechargeAmount = preset">
                ¥{{ preset }}
              </el-button>
              <el-input v-model="rechargeAmount" class="customAmountInput" inputmode="decimal" placeholder="自定义金额" :maxlength="10" />
            </div>
            <div class="payMethodRow">
              <el-button v-if="rechargeConfig.receivers.alipay" :type="rechargePayType === 'alipay' ? 'primary' : 'default'" plain @click="rechargePayType = 'alipay'">
                {{ rechargeConfig.alipayAuto ? "支付宝（自动到账）" : "支付宝" }}
              </el-button>
              <el-button v-if="rechargeConfig.receivers.wechat" :type="rechargePayType === 'wechat' ? 'success' : 'default'" plain @click="rechargePayType = 'wechat'">微信支付</el-button>
              <el-input v-if="!(rechargePayType === 'alipay' && rechargeConfig.alipayAuto)" v-model="rechargeUserNote" class="noteInput" placeholder="备注（可选）" :maxlength="100" />
              <el-button type="primary" :loading="rechargeCreating" :disabled="rechargeCreating || !rechargeAmount.trim()" @click="createRechargeOrder">
                {{ rechargePayType === "alipay" && rechargeConfig.alipayAuto ? "立即扫码充值" : "生成收款码" }}
              </el-button>
            </div>
          </template>
          <div v-if="activeOrder && activePayUrl" class="activeOrderBox">
            <div class="activeOrderHeader">
              <strong>请使用{{ activeOrder.payType === "wechat" ? "微信" : "支付宝" }}扫码支付 ¥{{ activeOrder.amount }}</strong>
              <el-tag v-if="activeOrderMode === 'alipayAuto'" type="success" size="small" effect="light">
                官方自动核验 · 支付后秒到账
              </el-tag>
              <el-tag v-else :type="activeOrder.paidReportedAt ? 'success' : 'warning'" size="small" effect="light">
                {{ activeOrder.paidReportedAt ? "已提交核验，等待管理员确认" : "待扫码支付" }}
              </el-tag>
            </div>
            <template v-if="activeOrderMode === 'alipayAuto'">
              <div class="dynamicQrBox">
                <slot name="qr" :value="activePayUrl" />
              </div>
              <div class="orderCodeRow">
                <span>订单号：</span>
                <code class="orderCode">{{ activeOrder.orderCode }}</code>
              </div>
              <p class="orderHint">请打开手机支付宝扫一扫完成付款。系统每 3 秒自动查询到账状态，付款成功后余额自动入账，无需人工审核。</p>
              <div class="activeOrderActions">
                <el-button tag="a" :href="activePayUrl" target="_blank" rel="noopener noreferrer" type="primary" plain>手机打开支付宝付款</el-button>
                <el-button type="primary" :loading="statusPolling" @click="checkActiveOrderStatus(true)">我已支付，立即查账</el-button>
                <el-button @click="closeActiveOrder">收起</el-button>
              </div>
            </template>
            <template v-else>
              <img class="orderQrImage" :src="activePayUrl" :alt="activeOrder.payType === 'wechat' ? '微信收款码' : '支付宝收款码'" />
              <div class="orderCodeRow">
                <span>付款备注订单码：</span>
                <code class="orderCode">{{ activeOrder.orderCode }}</code>
                <el-button size="small" @click="copyOrderCode(activeOrder.orderCode)">复制订单码</el-button>
              </div>
              <p class="orderHint">付款时请务必填写上述订单码作为备注；付完后上传付款截图并点击「我已付款，提交核验」，管理员核对金额后立即入账。</p>
              <div class="proofSection">
                <div class="proofRow">
                  <label class="proofUploadLabel">
                    <input type="file" accept="image/png,image/jpeg,image/webp" :disabled="proofSubmitting" @change="onProofSelected" />
                    <el-button tag="span" size="small" plain :disabled="proofSubmitting">
                      {{ proofPreviewUrl ? "重新选择付款截图" : "上传付款截图（推荐）" }}
                    </el-button>
                  </label>
                  <el-input v-model="proofNote" class="proofNoteInput" size="small" placeholder="可选：支付单号后6位或付款人昵称" :maxlength="120" :disabled="proofSubmitting" />
                </div>
                <img v-if="proofPreviewUrl" class="proofPreviewImage" :src="proofPreviewUrl" alt="付款截图预览" />
              </div>
              <div class="activeOrderActions">
                <el-button type="primary" :loading="proofSubmitting" :disabled="proofSubmitting" @click="submitPaymentProof(activeOrder.orderId)">
                  {{ activeOrder.paidReportedAt ? "更新付款凭证" : "我已付款，提交核验" }}
                </el-button>
                <el-button plain :loading="rechargeLoading" @click="refreshAfterPay">刷新到账状态</el-button>
                <el-button @click="closeActiveOrder">收起</el-button>
              </div>
            </template>
          </div>
          <div v-if="rechargeOrders.length" class="tableScroll">
            <table>
              <thead><tr><th scope="col">订单码</th><th scope="col">金额</th><th scope="col">方式</th><th scope="col">状态</th><th scope="col">时间</th><th scope="col">操作</th></tr></thead>
              <tbody>
                <tr v-for="order in rechargeOrders" :key="order.orderId">
                  <td class="orderCodeCell">{{ order.orderCode }}</td>
                  <td class="amountCell">
                    {{ order.status === "approved" && order.actualAmount && order.actualAmount !== order.amount ? `${order.actualAmount} (申请 ${order.amount})` : order.amount }} {{ order.currency }}
                  </td>
                  <td>{{ order.payType === "wechat" ? "微信" : "支付宝" }}</td>
                  <td>
                    <el-tag :type="order.status === 'approved' ? 'success' : order.status === 'rejected' ? 'danger' : order.status === 'cancelled' ? 'info' : order.paidReportedAt ? 'primary' : 'warning'" size="small" effect="light">
                      {{ order.status === "pending" && order.paidReportedAt ? (order.hasProof ? "已传凭证·待核验" : "已报付款·待核验") : rechargeStatusLabel(order.status) }}
                    </el-tag>
                  </td>
                  <td class="timeCell">{{ formatTime(order.createdAt) }}</td>
                  <td>
                    <template v-if="order.status === 'pending'">
                      <el-button size="small" text type="primary" :disabled="proofSubmitting" @click="submitPaymentProof(order.orderId)">已付款</el-button>
                      <el-button size="small" text type="danger" :disabled="cancellingOrderId === order.orderId" @click="cancelRechargeOrder(order)">取消</el-button>
                    </template>
                    <span v-else>{{ order.adminNote || "-" }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section class="transactions" aria-labelledby="accountTransactionsTitle">
          <h3 id="accountTransactionsTitle">{{ translate("最近账目") }}</h3>
          <p v-if="!balance.transactions.length" class="emptyText">{{ translate("暂无账目") }}</p>
          <div v-else class="tableScroll">
            <table>
              <thead><tr><th scope="col">{{ translate("时间") }}</th><th scope="col">{{ translate("类型") }}</th><th scope="col">{{ translate("金额") }}</th><th scope="col">{{ translate("状态") }}</th><th scope="col">{{ translate("说明") }}</th></tr></thead>
              <tbody>
                <tr v-for="transaction in balance.transactions" :key="transaction.id">
                  <td class="timeCell">{{ formatTime(transaction.createdAt) }}</td>
                  <td>{{ transaction.kind === 'credit' ? translate("增加余额") : translate("模型调用") }}</td>
                  <td class="amountCell">{{ formatAmount(transaction) }}</td>
                  <td>{{ transaction.status === 'reserved' ? translate("已预占") : transaction.status === 'released' ? translate("已释放") : translate("已结算") }}</td>
                  <td class="descriptionCell">{{ transaction.label || transaction.note }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>
    </section>
    <div class="accountActions">
      <el-button class="logoutButton" :loading="busy" :disabled="busy" @click="logout">{{ translate("退出登录") }}</el-button>
      <el-alert v-if="requestError" class="requestError" :title="requestError" type="error" :closable="false" showIcon />
    </div>
  </div>
</template>

<script setup lang="ts">
import { locale, translate } from "@toonforge/i18n/vue";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { ElAlert, ElButton, ElInput, ElMessage, ElSkeleton, ElTag } from "element-plus";
import type { BillingSnapshot, BillingTransaction, RechargeOrder, RechargeOrderPage, RechargeOrderStatus, RechargePayType } from "@toonforge/multi-tenant-billing/config";
import type { UserRequest } from "./types";
import "element-plus/es/components/alert/style/css";
import "element-plus/es/components/button/style/css";
import "element-plus/es/components/input/style/css";
import "element-plus/es/components/message/style/css";
import "element-plus/es/components/skeleton/style/css";
import "element-plus/es/components/tag/style/css";

const props = defineProps<{ request: UserRequest; userName: string; role?: "admin" | "user" }>();
const emit = defineEmits<{ loggedOut: [] }>();
const busy = ref(false);
const requestError = ref("");
const balance = ref<BillingSnapshot | null>(null);
const balanceLoading = ref(false);
const balanceError = ref("");
const rechargeConfig = ref<{ currency: "CNY" | "USD"; presets: string[]; receivers: { wechat: boolean; alipay: boolean }; alipayAuto?: boolean } | null>(null);
const rechargeOrders = ref<RechargeOrder[]>([]);
const rechargeLoading = ref(false);
const rechargeCreating = ref(false);
const rechargeError = ref("");
const rechargeAmount = ref("30");
const rechargePayType = ref<RechargePayType>("alipay");
const rechargeUserNote = ref("");
const activeOrder = ref<RechargeOrder | null>(null);
const activePayUrl = ref("");
const activeOrderMode = ref<"alipayAuto" | "manualQr">("manualQr");
const statusPolling = ref(false);
const cancellingOrderId = ref<string | null>(null);
const proofPreviewUrl = ref("");
const proofNote = ref("");
const proofSubmitting = ref(false);
let autoPollTimer: ReturnType<typeof setInterval> | undefined;
const timeFormat = computed(() => new Intl.DateTimeFormat(locale.value, {
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
}));
const controller = new AbortController();
let balanceRequest: AbortController | undefined;
let disposed = false;

function formatTime(value: number) {
  const date = new Date(value);
  return value > 0 && Number.isFinite(date.getTime()) ? timeFormat.value.format(date) : translate("未记录");
}

function formatAmount(transaction: BillingTransaction) {
  if (transaction.status === "reserved") return translate("待结算");
  const prefix = transaction.kind === "credit" ? "+"
    : transaction.status === "settled" && !/^0(?:\.0+)?$/.test(transaction.amount) ? "-" : "";
  return `${prefix}${transaction.amount} ${transaction.currency}`;
}

async function loadBalance() {
  if (props.role !== "user" || !props.userName || busy.value || disposed) return;
  balanceRequest?.abort();
  const request = new AbortController();
  const userName = props.userName;
  balanceRequest = request;
  balanceLoading.value = true;
  balanceError.value = "";
  try {
    const result = await props.request<BillingSnapshot>({ method: "GET", url: "/api/multiTenant/user/balance", signal: request.signal });
    if (!disposed && !request.signal.aborted && balanceRequest === request && props.role === "user" && props.userName === userName) balance.value = result;
  } catch (cause) {
    if (!disposed && !request.signal.aborted && balanceRequest === request) balanceError.value = cause instanceof Error ? cause.message : translate("读取余额失败，请重试");
  } finally {
    if (balanceRequest === request) { balanceRequest = undefined; balanceLoading.value = false; }
  }
}

function rechargeStatusLabel(status: RechargeOrderStatus) {
  if (status === "pending") return "待审核";
  if (status === "approved") return "已到账";
  if (status === "rejected") return "已拒绝";
  return "已取消";
}

async function loadRechargeData() {
  if (props.role !== "user" || !props.userName || busy.value || disposed) return;
  rechargeLoading.value = true;
  rechargeError.value = "";
  try {
    const [config, page] = await Promise.all([
      props.request<{ currency: "CNY" | "USD"; presets: string[]; receivers: { wechat: boolean; alipay: boolean }; alipayAuto?: boolean }>({
        method: "GET", url: "/api/multiTenant/user/recharge/config", signal: controller.signal,
      }),
      props.request<RechargeOrderPage>({
        method: "GET", url: "/api/multiTenant/user/recharge/list", signal: controller.signal,
      }),
    ]);
    if (disposed || controller.signal.aborted) return;
    rechargeConfig.value = config;
    if (config.alipayAuto && config.receivers.alipay && !activeOrder.value) rechargePayType.value = "alipay";
    else if (!config.receivers.alipay && config.receivers.wechat) rechargePayType.value = "wechat";
    else if (!config.receivers.wechat && config.receivers.alipay) rechargePayType.value = "alipay";
    rechargeOrders.value = page.items;
    if (activeOrder.value) {
      const updated = page.items.find(item => item.orderId === activeOrder.value?.orderId);
      if (updated && updated.status !== "pending") {
        activeOrder.value = null;
        activePayUrl.value = "";
        if (updated.status === "approved") ElMessage.success(`订单 ${updated.orderCode} 已到账`);
      }
    }
  } catch (cause) {
    if (!disposed && !controller.signal.aborted) rechargeError.value = cause instanceof Error ? cause.message : "读取充值信息失败";
  } finally {
    rechargeLoading.value = false;
  }
}

async function createRechargeOrder() {
  if (rechargeCreating.value || !rechargeConfig.value) return;
  const amount = rechargeAmount.value.trim();
  if (!/^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/.test(amount) || Number(amount) < 1) {
    rechargeError.value = "请输入 1 到 100000 之间的充值金额，最多 2 位小数";
    return;
  }
  rechargeCreating.value = true;
  rechargeError.value = "";
  try {
    const result = await props.request<{ order: RechargeOrder; payUrl: string; mode?: "alipayAuto" | "manualQr" }>({
      method: "POST", url: "/api/multiTenant/user/recharge/create",
      data: { currency: rechargeConfig.value.currency, amount, payType: rechargePayType.value, userNote: rechargeUserNote.value.trim() || undefined },
      signal: controller.signal,
    });
    activeOrder.value = result.order;
    activePayUrl.value = result.payUrl;
    activeOrderMode.value = result.mode === "alipayAuto" ? "alipayAuto" : "manualQr";
    proofPreviewUrl.value = "";
    proofNote.value = "";
    rechargeUserNote.value = "";
    stopAutoPoll();
    if (activeOrderMode.value === "alipayAuto") {
      autoPollTimer = setInterval(() => void checkActiveOrderStatus(false), 3000);
    }
    await loadRechargeData();
  } catch (cause) {
    if (!disposed && !controller.signal.aborted) rechargeError.value = cause instanceof Error ? cause.message : "创建充值订单失败";
  } finally {
    rechargeCreating.value = false;
  }
}

function readProofFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("读取截图失败"));
    reader.readAsDataURL(file);
  });
}

async function onProofSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    rechargeError.value = "付款截图不能超过 5MB";
    return;
  }
  try {
    proofPreviewUrl.value = await readProofFile(file);
    rechargeError.value = "";
  } catch (cause) {
    rechargeError.value = cause instanceof Error ? cause.message : "读取截图失败";
  }
}

async function submitPaymentProof(orderId: string) {
  if (proofSubmitting.value) return;
  proofSubmitting.value = true;
  rechargeError.value = "";
  try {
    const updated = await props.request<RechargeOrder>({
      method: "POST", url: "/api/multiTenant/user/recharge/submitProof",
      data: {
        orderId,
        ...(proofNote.value.trim() ? { userNote: proofNote.value.trim() } : {}),
        ...(activeOrder.value?.orderId === orderId && proofPreviewUrl.value ? { proofDataUrl: proofPreviewUrl.value } : {}),
      },
      signal: controller.signal,
    });
    if (activeOrder.value?.orderId === orderId) activeOrder.value = updated;
    ElMessage.success("已提交付款核验，请等待管理员确认到账");
    await loadRechargeData();
  } catch (cause) {
    if (!disposed && !controller.signal.aborted) rechargeError.value = cause instanceof Error ? cause.message : "提交付款核验失败";
  } finally {
    proofSubmitting.value = false;
  }
}

async function cancelRechargeOrder(order: RechargeOrder) {
  cancellingOrderId.value = order.orderId;
  rechargeError.value = "";
  try {
    await props.request({
      method: "POST", url: "/api/multiTenant/user/recharge/cancel",
      data: { orderId: order.orderId }, signal: controller.signal,
    });
    if (activeOrder.value?.orderId === order.orderId) closeActiveOrder();
    ElMessage.success("订单已取消");
    await loadRechargeData();
  } catch (cause) {
    if (!disposed && !controller.signal.aborted) rechargeError.value = cause instanceof Error ? cause.message : "取消订单失败";
  } finally {
    cancellingOrderId.value = null;
  }
}

async function refreshAfterPay() {
  await Promise.all([loadRechargeData(), loadBalance()]);
}

function stopAutoPoll() {
  if (autoPollTimer) {
    clearInterval(autoPollTimer);
    autoPollTimer = undefined;
  }
}

async function checkActiveOrderStatus(manual = false) {
  const current = activeOrder.value;
  if (!current || disposed || statusPolling.value) return;
  statusPolling.value = true;
  try {
    const updated = await props.request<RechargeOrder>({
      method: "GET",
      url: `/api/multiTenant/user/recharge/status?orderId=${encodeURIComponent(current.orderId)}`,
      signal: controller.signal,
    });
    if (disposed || controller.signal.aborted) return;
    if (updated.status === "approved") {
      stopAutoPoll();
      closeActiveOrder();
      ElMessage.success(`支付成功！已自动到账 ¥${updated.actualAmount || updated.amount}`);
      await Promise.all([loadBalance(), loadRechargeData()]);
    } else if (updated.status !== "pending") {
      stopAutoPoll();
      closeActiveOrder();
      await loadRechargeData();
    } else if (manual) {
      ElMessage.info("暂未查到支付成功记录，如刚完成支付请稍等 2 秒再试");
    }
  } catch (cause) {
    if (manual && !disposed && !controller.signal.aborted) {
      rechargeError.value = cause instanceof Error ? cause.message : "查询订单状态失败";
    }
  } finally {
    statusPolling.value = false;
  }
}

function closeActiveOrder() {
  stopAutoPoll();
  activeOrder.value = null;
  activePayUrl.value = "";
  activeOrderMode.value = "manualQr";
  proofPreviewUrl.value = "";
  proofNote.value = "";
}

async function copyOrderCode(code: string) {
  try {
    await navigator.clipboard.writeText(code);
    ElMessage.success("已复制订单码");
  } catch {
    ElMessage.info(`请手动复制：${code}`);
  }
}

watch(() => [props.userName, props.role], () => {
  balanceRequest?.abort();
  balanceRequest = undefined;
  balanceLoading.value = false;
  balance.value = null;
  balanceError.value = "";
  activeOrder.value = null;
  activePayUrl.value = "";
  void loadBalance();
  void loadRechargeData();
}, { immediate: true });

async function logout() {
  if (busy.value) return;
  balanceRequest?.abort();
  busy.value = true;
  requestError.value = "";
  try {
    await props.request({ method: "POST", url: "/api/multiTenant/user/logout", signal: controller.signal });
    emit("loggedOut");
  } catch (cause) {
    if (!controller.signal.aborted) requestError.value = cause instanceof Error ? cause.message : translate("退出登录失败，请重试");
  } finally { busy.value = false; }
}

onBeforeUnmount(() => {
  disposed = true;
  stopAutoPoll();
  controller.abort();
  balanceRequest?.abort();
});
</script>

<style lang="scss" scoped>
.account {
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
  min-width: 0;

  .identityRow {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
    padding: 4px 0;

    .accountAvatar {
      display: inline-flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border-radius: var(--el-border-radius-base);
      background: var(--el-color-primary-light-9);
      color: var(--el-color-primary);
      font-size: 18px;
      font-weight: 600;
      line-height: 1;
    }

    .userName { min-width: 0; margin: 0; color: var(--el-text-color-primary); font-size: 15px; font-weight: 600; line-height: 1.6; overflow-wrap: anywhere; }
  }

  .accountActions {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 16px;
    padding-top: 24px;
    border-top: 1px solid var(--el-border-color-light);

    .logoutButton { min-height: 40px; margin-left: 0; }
    .requestError {
      align-items: flex-start;

      :deep(.el-alert__title) { line-height: 1.5; overflow-wrap: anywhere; }
    }
  }

  .billingSection {
    display: grid;
    gap: 20px;
    min-width: 0;
    padding-top: 24px;
    border-top: 1px solid var(--el-border-color-light);

    h3 { margin: 0; color: var(--el-text-color-primary); font-size: 15px; font-weight: 600; line-height: 1.6; }

    .sectionHeader {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;

      .el-button { min-height: 40px; margin: 0; }
    }

    .walletList {
      .walletRow {
        padding: 16px 0;
        border-bottom: 1px solid var(--el-border-color-lighter);

        &:first-child { padding-top: 0; }
        h4 { margin: 0 0 12px; font-size: 14px; font-weight: 600; line-height: 1.6; }
        dl {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
          margin: 0;

          dt { color: var(--el-text-color-regular); font-size: 13px; line-height: 1.6; }
          dd { margin: 6px 0 0; font-size: 14px; line-height: 1.6; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
        }
      }
    }

    .rechargeSection {
      display: grid;
      gap: 14px;
      padding: 16px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: var(--el-border-radius-base);

      .presetRow,
      .payMethodRow {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
      }

      .customAmountInput { width: 140px; }
      .noteInput { flex: 1; min-width: 140px; }
      .orderCodeCell { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600; white-space: nowrap; }

      .activeOrderBox {
        display: grid;
        justify-items: center;
        gap: 12px;
        padding: 16px;
        border-radius: var(--el-border-radius-base);
        background: var(--el-fill-color-lighter);
        text-align: center;

        .activeOrderHeader { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px; }
        .orderQrImage { width: 220px; max-width: 100%; border-radius: var(--el-border-radius-base); background: #fff; padding: 8px; }
        .dynamicQrBox { display: inline-flex; padding: 10px; border-radius: var(--el-border-radius-base); background: #fff; }
        .orderCodeRow { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; }
        .orderCode { padding: 2px 8px; border-radius: 4px; background: var(--el-bg-color); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 15px; font-weight: 700; }
        .orderHint { margin: 0; color: var(--el-text-color-regular); font-size: 13px; line-height: 1.6; }
        .proofSection { display: grid; gap: 10px; width: 100%; max-width: 440px; }
        .proofRow { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; }
        .proofUploadLabel { display: inline-flex; cursor: pointer; input { display: none; } }
        .proofNoteInput { flex: 1; min-width: 180px; }
        .proofPreviewImage { max-width: 240px; max-height: 220px; margin: 0 auto; border-radius: var(--el-border-radius-base); border: 1px solid var(--el-border-color); object-fit: contain; }
        .activeOrderActions { display: flex; flex-wrap: wrap; gap: 10px; }
      }
    }

    .transactions {
      min-width: 0;

      .emptyText { margin: 12px 0 0; color: var(--el-text-color-regular); font-size: 14px; line-height: 1.7; }
      .tableScroll {
        max-width: 100%;
        margin-top: 12px;
        overflow-x: auto;

        table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
          line-height: 1.6;

          th, td { padding: 12px; border-bottom: 1px solid var(--el-border-color-lighter); text-align: start; }
          th { color: var(--el-text-color-regular); font-weight: 500; white-space: nowrap; }
          td { color: var(--el-text-color-primary); }
          .timeCell, .amountCell { white-space: nowrap; font-variant-numeric: tabular-nums; }
          .descriptionCell { min-width: 120px; max-width: 240px; overflow-wrap: anywhere; }
        }
      }
    }

    @media (max-width: 480px) {
      .walletList .walletRow dl { grid-template-columns: minmax(0, 1fr); gap: 12px; }
    }
  }
}
</style>
