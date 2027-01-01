<template>
  <section class="ordersPage">
    <section class="alipayCard" aria-labelledby="alipayConfigTitle">
      <div class="cardHeader">
        <div>
          <div class="titleWithMeta">
            <h2 id="alipayConfigTitle">支付宝官方当面付（全自动到账）</h2>
            <el-tag :type="alipayForm.enabled ? 'success' : 'info'" size="small" effect="light">
              {{ alipayForm.enabled ? (alipayForm.sandbox ? "已启用（沙箱测试）" : "已启用（正式收款）") : "未启用" }}
            </el-tag>
          </div>
          <p class="hintText">启用后，用户选择「支付宝」充值会自动生成动态付款二维码，扫码后由程序 RSA2 验签并严格核对实付金额，1 秒自动入账，无需管理员审核。</p>
        </div>
        <el-switch v-model="alipayForm.enabled" :disabled="alipayLoading || alipaySaving" activeText="开启自动到账" />
      </div>
      <el-alert v-if="alipayError" :title="alipayError" type="error" :closable="false" showIcon />
      <el-form class="alipayForm" labelPosition="top" :disabled="alipayLoading || alipaySaving" @submit.prevent="saveAlipay">
        <div class="alipayGrid">
          <el-form-item label="支付宝应用 AppID" for="alipayAppId">
            <el-input id="alipayAppId" v-model="alipayForm.appId" dir="ltr" placeholder="例如 2021004123456789" :maxlength="64" />
          </el-form-item>
          <el-form-item label="回调地址前缀（公网用户端地址）" for="alipayNotifyBase">
            <el-input id="alipayNotifyBase" v-model="alipayForm.notifyBaseUrl" dir="ltr" placeholder="例如 https://app.你的域名.com 或 http://你的服务器IP:10888" :maxlength="512" />
          </el-form-item>
        </div>
        <div class="alipayGrid">
          <el-form-item :label="alipayMeta.hasPrivateKey ? '应用私钥 RSA2（已保存，留空表示不修改）' : '应用私钥 RSA2'" for="alipayPrivateKey">
            <el-input id="alipayPrivateKey" v-model="alipayForm.privateKey" type="textarea" :rows="3" dir="ltr" placeholder="粘贴支付宝开放平台生成的应用私钥（支持纯 Base64 或 PEM）" />
          </el-form-item>
          <el-form-item :label="alipayMeta.hasAlipayPublicKey ? '支付宝公钥 RSA2（已保存，留空表示不修改）' : '支付宝公钥 RSA2'" for="alipayPublicKey">
            <el-input id="alipayPublicKey" v-model="alipayForm.alipayPublicKey" type="textarea" :rows="3" dir="ltr" placeholder="粘贴「支付宝公钥」（注意不是应用公钥）" />
          </el-form-item>
        </div>
        <div class="alipayFooterRow">
          <el-checkbox v-model="alipayForm.sandbox">沙箱测试模式（使用开放平台沙箱网关免费测通，正式收款请取消勾选）</el-checkbox>
          <el-button type="primary" nativeType="submit" :loading="alipaySaving" :disabled="alipayLoading || alipaySaving">保存支付宝配置</el-button>
        </div>
        <p class="notifyHint">
          异步回调接口：<code>{{ (alipayForm.notifyBaseUrl.trim().replace(/\/+$/, "") || "http://你的服务器IP:10888") + "/api/multiTenant/payment/alipay/notify" }}</code>
          （无需在支付宝后台单独配死，下单时已自动附带 `notify_url`，并同时支持主动查单 `alipay.trade.query` 双保险）
        </p>
      </el-form>
    </section>

    <section class="qrCard" aria-labelledby="qrSettingsTitle">
      <div class="cardHeader">
        <div>
          <h2 id="qrSettingsTitle">收款码设置</h2>
          <p class="hintText">上传你的个人微信、支付宝收款码。用户下单后需扫码并提交付款核验；你在下方点「核验到账」并二次核对实收金额，防漏单、防少付错付。</p>
        </div>
        <el-button :loading="qrLoading" :disabled="qrLoading || qrSaving !== null" @click="loadQr">刷新收款码</el-button>
      </div>
      <el-alert v-if="qrError" :title="qrError" type="error" :closable="false" showIcon />
      <div class="qrGrid">
        <div v-for="item in qrItems" :key="item.payType" class="qrItem">
          <div class="qrItemHeader">
            <strong>{{ item.label }}</strong>
            <el-tag :type="qrState[item.payType] ? 'success' : 'info'" size="small" effect="light">
              {{ qrState[item.payType] ? "已配置" : "未配置" }}
            </el-tag>
          </div>
          <div class="qrPreview">
            <img v-if="item.url" :src="item.url" :alt="item.label" />
            <span v-else class="qrEmpty">暂未上传</span>
          </div>
          <label class="uploadLabel" :class="{ disabled: qrSaving !== null }">
            <input type="file" accept="image/png,image/jpeg,image/webp" :disabled="qrSaving !== null" @change="event => onFileSelected(item.payType, event)" />
            <el-button tag="span" type="primary" plain :loading="qrSaving === item.payType" :disabled="qrSaving !== null">
              {{ qrState[item.payType] ? "更换收款码" : "上传收款码" }}
            </el-button>
          </label>
        </div>
      </div>
    </section>

    <section class="ordersCard" aria-labelledby="ordersListTitle">
      <div class="cardHeader">
        <div class="titleWithMeta">
          <h2 id="ordersListTitle">收款核验与充值订单</h2>
          <el-tag v-if="reportedPendingCount > 0" type="danger" size="small" effect="dark">
            {{ reportedPendingCount }} 笔已报付款待核验
          </el-tag>
        </div>
        <div class="toolbar">
          <el-select v-model="statusFilter" class="statusSelect" @change="searchOrders">
            <el-option value="all" label="全部状态" />
            <el-option value="pending" label="待审核" />
            <el-option value="approved" label="已通过" />
            <el-option value="rejected" label="已拒绝" />
            <el-option value="cancelled" label="已取消" />
          </el-select>
          <el-input v-model="searchText" class="searchInput" placeholder="搜索用户名或订单码" clearable @keyup.enter="searchOrders" @clear="searchOrders" />
          <el-button :loading="loading" :disabled="loading" @click="loadOrders()">刷新</el-button>
        </div>
      </div>
      <el-alert v-if="requestError" :title="requestError" type="error" :closable="false" showIcon />
      <div class="tableScroll">
        <el-table v-loading="loading" :data="orders" emptyText="暂无充值订单">
          <el-table-column prop="orderCode" label="订单码" minWidth="130">
            <template #default="{ row }">
              <code class="orderCode">{{ row.orderCode }}</code>
            </template>
          </el-table-column>
          <el-table-column prop="userName" label="用户" minWidth="110" />
          <el-table-column label="申请 / 实收金额" minWidth="150">
            <template #default="{ row }">
              <div class="moneyStack">
                <span class="moneyText">{{ row.amount }} {{ row.currency }}</span>
                <span v-if="row.status === 'approved' && row.actualAmount && row.actualAmount !== row.amount" class="actualDiffText">
                  实收 {{ row.actualAmount }} {{ row.currency }}
                </span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="方式" width="84">
            <template #default="{ row }">
              {{ row.payType === "wechat" ? "微信" : "支付宝" }}
            </template>
          </el-table-column>
          <el-table-column label="付款核验状态" width="136">
            <template #default="{ row }">
              <el-tag v-if="row.status === 'pending' && row.paidReportedAt" type="primary" size="small" effect="light">
                {{ row.hasProof ? "已传截图·待核验" : "已报付款·待核验" }}
              </el-tag>
              <el-tag v-else :type="statusType(row.status)" size="small" effect="light">{{ statusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="userNote" label="用户备注" minWidth="130" showOverflowTooltip />
          <el-table-column prop="adminNote" label="审核备注" minWidth="140" showOverflowTooltip />
          <el-table-column label="创建时间" minWidth="145">
            <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="185" fixed="right">
            <template #default="{ row }">
              <div v-if="row.status === 'pending'" class="rowActions">
                <el-button type="primary" size="small" :disabled="reviewingId !== null" @click="openVerifyDialog(row as RechargeOrder)">核验到账</el-button>
                <el-button type="danger" plain size="small" :disabled="reviewingId !== null" @click="rejectOrder(row as RechargeOrder)">拒绝</el-button>
              </div>
              <span v-else class="doneText">{{ formatTime(row.reviewedAt || row.updatedAt) }}</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <div class="paginationBar">
        <el-pagination
          v-model:currentPage="page"
          :pageSize="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          @currentChange="loadOrders()" />
      </div>
    </section>

    <el-dialog
      v-model="verifyVisible"
      title="核验到账并确认金额"
      width="min(580px, calc(100vw - 32px))"
      alignCenter
      appendToBody
      :closeOnClickModal="false"
      :closeOnPressEscape="reviewingId === null"
      :showClose="reviewingId === null"
      @closed="clearVerifyDialog">
      <div v-if="verifyTarget" class="verifyBody">
        <div class="verifySummary">
          <div class="summaryRow"><span>用户账号</span><strong>{{ verifyTarget.userName }}</strong></div>
          <div class="summaryRow"><span>订单码</span><code class="orderCode">{{ verifyTarget.orderCode }}</code></div>
          <div class="summaryRow"><span>收款方式</span><strong>{{ verifyTarget.payType === "wechat" ? "微信收款" : "支付宝收款" }}</strong></div>
          <div class="summaryRow"><span>订单申请金额</span><strong class="expectedAmount">¥{{ verifyTarget.amount }} {{ verifyTarget.currency }}</strong></div>
          <div v-if="verifyTarget.userNote" class="summaryRow"><span>用户备注</span><span>{{ verifyTarget.userNote }}</span></div>
        </div>

        <div class="proofPanel">
          <div class="proofTitle">
            <span>用户付款截图</span>
            <el-tag :type="verifyTarget.hasProof ? 'success' : 'info'" size="small" effect="light">
              {{ verifyTarget.hasProof ? "已上传" : "未上传" }}
            </el-tag>
          </div>
          <p v-if="proofLoading" class="proofPlaceholder">正在加载付款截图…</p>
          <a v-else-if="verifyProofUrl" :href="verifyProofUrl" target="_blank" rel="noopener noreferrer" class="proofLink" title="点击在新窗口查看大图">
            <img :src="verifyProofUrl" alt="用户付款截图" />
          </a>
          <p v-else class="proofPlaceholder">用户未上传截图，请直接在你的手机微信/支付宝收款记录中核对订单码 <code>{{ verifyTarget.orderCode }}</code> 和金额。</p>
        </div>

        <div class="verifyCheckBox">
          <label class="verifyLabel" for="actualReceivedAmountInput">
            <strong>请核对手机实际收款，并输入实收金额（{{ verifyTarget.currency }}）</strong>
          </label>
          <el-input
            id="actualReceivedAmountInput"
            v-model="verifyActualAmount"
            inputmode="decimal"
            :placeholder="`例如 ${verifyTarget.amount}`"
            :maxlength="12"
            :disabled="reviewingId !== null" />
          <el-alert
            v-if="amountCheckState === 'match'"
            title="实收金额与订单申请金额完全一致，可以确认入账。"
            type="success"
            :closable="false"
            showIcon />
          <template v-else-if="amountCheckState === 'mismatch'">
            <el-alert
              :title="`实收金额（${verifyActualAmount.trim()} ${verifyTarget.currency}）与订单申请金额（${verifyTarget.amount} ${verifyTarget.currency}）不一致！`"
              type="error"
              :closable="false"
              showIcon />
            <el-checkbox v-model="verifyAllowMismatch" :disabled="reviewingId !== null">
              我已核对手机到账记录，确认按实收金额 {{ verifyActualAmount.trim() }} {{ verifyTarget.currency }} 入账
            </el-checkbox>
          </template>
          <el-input
            v-model="verifyAdminNote"
            placeholder="审核备注（可选，例如微信交易单号后4位）"
            :maxlength="200"
            :disabled="reviewingId !== null" />
          <el-alert v-if="verifyError" :title="verifyError" type="error" :closable="false" showIcon />
        </div>
      </div>
      <template #footer>
        <div class="dialogFooter">
          <el-button :disabled="reviewingId !== null" @click="verifyVisible = false">取消</el-button>
          <el-button
            type="primary"
            :loading="reviewingId !== null"
            :disabled="!canConfirmVerify || reviewingId !== null"
            @click="confirmVerify">
            {{ amountCheckState === "mismatch" ? `按实收 ${verifyActualAmount.trim()} 入账` : "确认到账并入账" }}
          </el-button>
        </div>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { locale } from "@toonforge/i18n/vue";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ElAlert, ElButton, ElCheckbox, ElDialog, ElForm, ElFormItem, ElInput, ElMessage, ElMessageBox, ElOption, ElPagination, ElSelect, ElSwitch, ElTable, ElTableColumn, ElTag, vLoading } from "element-plus";
import type { RechargeOrder, RechargeOrderPage, RechargeOrderStatus, RechargePayType } from "@toonforge/multi-tenant-billing/config";
import type { AdminRequest } from "../types";
import "element-plus/es/components/alert/style/css";
import "element-plus/es/components/button/style/css";
import "element-plus/es/components/checkbox/style/css";
import "element-plus/es/components/dialog/style/css";
import "element-plus/es/components/form/style/css";
import "element-plus/es/components/form-item/style/css";
import "element-plus/es/components/input/style/css";
import "element-plus/es/components/loading/style/css";
import "element-plus/es/components/message/style/css";
import "element-plus/es/components/message-box/style/css";
import "element-plus/es/components/option/style/css";
import "element-plus/es/components/pagination/style/css";
import "element-plus/es/components/select/style/css";
import "element-plus/es/components/switch/style/css";
import "element-plus/es/components/table/style/css";
import "element-plus/es/components/table-column/style/css";
import "element-plus/es/components/tag/style/css";

const props = defineProps<{ request: AdminRequest; onSessionExpired?: () => void }>();

const loading = ref(false);
const requestError = ref("");
const orders = ref<RechargeOrder[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = 20;
const statusFilter = ref<"all" | RechargeOrderStatus>("pending");
const searchText = ref("");
const reviewingId = ref<string | null>(null);

const verifyVisible = ref(false);
const verifyTarget = ref<RechargeOrder | null>(null);
const verifyActualAmount = ref("");
const verifyAllowMismatch = ref(false);
const verifyAdminNote = ref("");
const verifyProofUrl = ref("");
const proofLoading = ref(false);
const verifyError = ref("");

const qrLoading = ref(false);
const qrSaving = ref<RechargePayType | null>(null);
const qrError = ref("");
const qrState = ref<{ wechat: boolean; alipay: boolean }>({ wechat: false, alipay: false });
const wechatUrl = ref("");
const alipayUrl = ref("");
const alipayLoading = ref(false);
const alipaySaving = ref(false);
const alipayError = ref("");
const alipayForm = ref({ enabled: false, sandbox: false, appId: "", privateKey: "", alipayPublicKey: "", notifyBaseUrl: "" });
const alipayMeta = ref({ hasPrivateKey: false, hasAlipayPublicKey: false });
const qrItems = computed(() => [
  { payType: "wechat" as const, label: "微信收款码", url: wechatUrl.value },
  { payType: "alipay" as const, label: "支付宝收款码", url: alipayUrl.value },
]);
const reportedPendingCount = computed(() => orders.value.filter(item => item.status === "pending" && item.paidReportedAt > 0).length);

function parseCents(value: string): number | null {
  const trimmed = value.trim();
  if (!/^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return cents >= 100 && cents <= 10000000 ? cents : null;
}

const amountCheckState = computed<"empty" | "invalid" | "match" | "mismatch">(() => {
  const target = verifyTarget.value;
  const raw = verifyActualAmount.value.trim();
  if (!target || !raw) return "empty";
  const actualCents = parseCents(raw);
  const expectedCents = parseCents(target.amount);
  if (actualCents === null || expectedCents === null) return "invalid";
  return actualCents === expectedCents ? "match" : "mismatch";
});

const canConfirmVerify = computed(() =>
  amountCheckState.value === "match" || (amountCheckState.value === "mismatch" && verifyAllowMismatch.value),
);

const timeFormat = computed(() => new Intl.DateTimeFormat(locale.value, {
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
}));
const controller = new AbortController();
let pollTimer: ReturnType<typeof setInterval> | undefined;

function formatTime(value: number) {
  const date = new Date(value);
  return value > 0 && Number.isFinite(date.getTime()) ? timeFormat.value.format(date) : "-";
}

function statusLabel(status: RechargeOrderStatus) {
  if (status === "pending") return "待付款";
  if (status === "approved") return "已通过";
  if (status === "rejected") return "已拒绝";
  return "已取消";
}

function statusType(status: RechargeOrderStatus) {
  if (status === "approved") return "success";
  if (status === "rejected") return "danger";
  if (status === "cancelled") return "info";
  return "warning";
}

function handleAuthError(cause: unknown) {
  const err = cause as { status?: number; code?: number };
  if (err?.status === 401 || err?.code === 401) {
    props.onSessionExpired?.();
    return true;
  }
  return false;
}

async function loadQr() {
  qrLoading.value = true;
  qrError.value = "";
  try {
    const result = await props.request<{ status: { wechat: boolean; alipay: boolean }; wechatUrl: string; alipayUrl: string }>({
      method: "GET", url: "/api/multiTenant/billing/orders/qrGet", signal: controller.signal,
    });
    qrState.value = result.status;
    wechatUrl.value = result.wechatUrl;
    alipayUrl.value = result.alipayUrl;
  } catch (cause) {
    if (!controller.signal.aborted && !handleAuthError(cause)) {
      qrError.value = cause instanceof Error ? cause.message : "读取收款码失败";
    }
  } finally {
    qrLoading.value = false;
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

async function onFileSelected(payType: RechargePayType, event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    qrError.value = "图片大小不能超过 5MB";
    return;
  }
  qrSaving.value = payType;
  qrError.value = "";
  try {
    const dataUrl = await readAsDataUrl(file);
    await props.request({
      method: "POST", url: "/api/multiTenant/billing/orders/qrSave",
      data: { payType, dataUrl }, signal: controller.signal,
    });
    ElMessage.success(payType === "wechat" ? "微信收款码已保存" : "支付宝收款码已保存");
    await loadQr();
  } catch (cause) {
    if (!controller.signal.aborted && !handleAuthError(cause)) {
      qrError.value = cause instanceof Error ? cause.message : "保存收款码失败";
    }
  } finally {
    qrSaving.value = null;
  }
}

async function loadOrders(silent = false) {
  if (!silent) loading.value = true;
  requestError.value = "";
  try {
    const result = await props.request<RechargeOrderPage>({
      method: "GET", url: "/api/multiTenant/billing/orders/list",
      params: { status: statusFilter.value, search: searchText.value.trim(), page: page.value, pageSize },
      signal: controller.signal,
    });
    orders.value = result.items;
    total.value = result.total;
  } catch (cause) {
    if (!controller.signal.aborted && !handleAuthError(cause) && !silent) {
      requestError.value = cause instanceof Error ? cause.message : "读取充值订单失败";
    }
  } finally {
    if (!silent) loading.value = false;
  }
}

function searchOrders() {
  page.value = 1;
  void loadOrders();
}

async function openVerifyDialog(order: RechargeOrder) {
  verifyTarget.value = order;
  verifyActualAmount.value = "";
  verifyAllowMismatch.value = false;
  verifyAdminNote.value = "";
  verifyProofUrl.value = "";
  verifyError.value = "";
  verifyVisible.value = true;
  if (!order.hasProof) return;
  proofLoading.value = true;
  try {
    const result = await props.request<{ orderId: string; proofDataUrl: string }>({
      method: "GET", url: "/api/multiTenant/billing/orders/proofGet",
      params: { orderId: order.orderId }, signal: controller.signal,
    });
    if (verifyTarget.value?.orderId === order.orderId) verifyProofUrl.value = result.proofDataUrl;
  } catch (cause) {
    if (!controller.signal.aborted && !handleAuthError(cause)) {
      verifyError.value = cause instanceof Error ? cause.message : "加载付款截图失败";
    }
  } finally {
    proofLoading.value = false;
  }
}

function clearVerifyDialog() {
  verifyTarget.value = null;
  verifyActualAmount.value = "";
  verifyAllowMismatch.value = false;
  verifyAdminNote.value = "";
  verifyProofUrl.value = "";
  verifyError.value = "";
}

async function confirmVerify() {
  const target = verifyTarget.value;
  if (!target || !canConfirmVerify.value || reviewingId.value !== null) return;
  reviewingId.value = target.orderId;
  verifyError.value = "";
  try {
    await props.request({
      method: "POST",
      url: "/api/multiTenant/billing/orders/approve",
      data: {
        orderId: target.orderId,
        actualAmount: verifyActualAmount.value.trim(),
        allowMismatch: amountCheckState.value === "mismatch" ? verifyAllowMismatch.value : false,
        adminNote: verifyAdminNote.value.trim() || undefined,
      },
      signal: controller.signal,
    });
    ElMessage.success(`已确认实收 ${verifyActualAmount.value.trim()} ${target.currency} 并自动入账`);
    verifyVisible.value = false;
    await loadOrders();
  } catch (cause) {
    if (!controller.signal.aborted && !handleAuthError(cause)) {
      verifyError.value = cause instanceof Error ? cause.message : "确认入账失败，请重试";
    }
  } finally {
    reviewingId.value = null;
  }
}

async function rejectOrder(order: RechargeOrder) {
  try {
    const result = await ElMessageBox.prompt(
      `确定拒绝用户 ${order.userName} 的充值订单 ${order.orderCode}（申请 ¥${order.amount}）吗？`,
      `拒绝订单 ${order.orderCode}`,
      { confirmButtonText: "确认拒绝", cancelButtonText: "取消", inputPlaceholder: "拒绝原因（例如未收到付款）", inputValue: "" },
    );
    reviewingId.value = order.orderId;
    await props.request({
      method: "POST",
      url: "/api/multiTenant/billing/orders/reject",
      data: { orderId: order.orderId, adminNote: result.value?.trim() || undefined },
      signal: controller.signal,
    });
    ElMessage.success("已拒绝订单");
    await loadOrders();
  } catch (cause) {
    if (cause === "cancel" || cause === "close") return;
    if (!controller.signal.aborted && !handleAuthError(cause)) {
      requestError.value = cause instanceof Error ? cause.message : "操作失败，请重试";
    }
  } finally {
    reviewingId.value = null;
  }
}

async function loadAlipayConfig() {
  alipayLoading.value = true;
  alipayError.value = "";
  try {
    const result = await props.request<{ enabled: boolean; sandbox: boolean; appId: string; notifyBaseUrl: string; hasPrivateKey: boolean; hasAlipayPublicKey: boolean }>({
      method: "GET", url: "/api/multiTenant/alipay/get", signal: controller.signal,
    });
    alipayForm.value.enabled = result.enabled;
    alipayForm.value.sandbox = result.sandbox;
    alipayForm.value.appId = result.appId;
    alipayForm.value.notifyBaseUrl = result.notifyBaseUrl;
    alipayForm.value.privateKey = "";
    alipayForm.value.alipayPublicKey = "";
    alipayMeta.value = { hasPrivateKey: result.hasPrivateKey, hasAlipayPublicKey: result.hasAlipayPublicKey };
  } catch (cause) {
    if (!controller.signal.aborted && !handleAuthError(cause)) {
      alipayError.value = cause instanceof Error ? cause.message : "读取支付宝配置失败";
    }
  } finally {
    alipayLoading.value = false;
  }
}

async function saveAlipay() {
  if (alipaySaving.value) return;
  alipaySaving.value = true;
  alipayError.value = "";
  try {
    const result = await props.request<{ enabled: boolean; sandbox: boolean; appId: string; notifyBaseUrl: string; hasPrivateKey: boolean; hasAlipayPublicKey: boolean }>({
      method: "PUT", url: "/api/multiTenant/alipay/save",
      data: {
        enabled: alipayForm.value.enabled,
        sandbox: alipayForm.value.sandbox,
        appId: alipayForm.value.appId.trim(),
        notifyBaseUrl: alipayForm.value.notifyBaseUrl.trim(),
        ...(alipayForm.value.privateKey.trim() ? { privateKey: alipayForm.value.privateKey.trim() } : {}),
        ...(alipayForm.value.alipayPublicKey.trim() ? { alipayPublicKey: alipayForm.value.alipayPublicKey.trim() } : {}),
      },
      signal: controller.signal,
    });
    alipayForm.value.privateKey = "";
    alipayForm.value.alipayPublicKey = "";
    alipayMeta.value = { hasPrivateKey: result.hasPrivateKey, hasAlipayPublicKey: result.hasAlipayPublicKey };
    ElMessage.success(result.enabled ? "支付宝当面付已保存并启用" : "支付宝当面付配置已保存");
  } catch (cause) {
    if (!controller.signal.aborted && !handleAuthError(cause)) {
      alipayError.value = cause instanceof Error ? cause.message : "保存支付宝配置失败";
    }
  } finally {
    alipaySaving.value = false;
  }
}

onMounted(() => {
  void loadAlipayConfig();
  void loadQr();
  void loadOrders();
  pollTimer = setInterval(() => {
    if (!verifyVisible.value && document.visibilityState === "visible") void loadOrders(true);
  }, 15000);
});
onBeforeUnmount(() => {
  clearInterval(pollTimer);
  controller.abort();
});
</script>

<style lang="scss" scoped>
.ordersPage {
  display: grid;
  gap: 20px;

  .alipayCard,
  .qrCard,
  .ordersCard {
    display: grid;
    gap: 16px;
    padding: 20px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: var(--el-border-radius-base);
    background: var(--el-bg-color-overlay);
  }

  .alipayForm {
    display: grid;
    gap: 8px;
    .alipayGrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0 16px; }
    .alipayFooterRow { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .notifyHint { margin: 4px 0 0; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
  }

  .cardHeader {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;

    h2 { margin: 0; font-size: 16px; font-weight: 600; }
    .titleWithMeta { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
    .hintText { margin: 6px 0 0; color: var(--el-text-color-regular); font-size: 13px; line-height: 1.6; }
  }

  .qrGrid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 280px));
    gap: 16px;

    .qrItem {
      display: grid;
      gap: 12px;
      padding: 16px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: var(--el-border-radius-base);

      .qrItemHeader { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .qrPreview {
        display: grid;
        place-items: center;
        height: 180px;
        border-radius: var(--el-border-radius-base);
        background: var(--el-fill-color-lighter);
        overflow: hidden;
        img { max-width: 100%; max-height: 100%; object-fit: contain; }
        .qrEmpty { color: var(--el-text-color-secondary); font-size: 13px; }
      }
      .uploadLabel {
        display: inline-flex;
        cursor: pointer;
        input { display: none; }
        &.disabled { pointer-events: none; opacity: 0.6; }
      }
    }
  }

  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    .statusSelect { width: 120px; }
    .searchInput { width: 200px; }
  }

  .tableScroll { overflow-x: auto; }
  .orderCode { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600; }
  .moneyStack { display: grid; gap: 2px; }
  .moneyText { font-variant-numeric: tabular-nums; font-weight: 600; }
  .actualDiffText { color: var(--el-color-warning); font-size: 12px; font-variant-numeric: tabular-nums; }
  .rowActions { display: flex; gap: 8px; }
  .doneText { color: var(--el-text-color-secondary); font-size: 12px; }
  .paginationBar { display: flex; justify-content: flex-end; }
}

.verifyBody {
  display: grid;
  gap: 16px;

  .verifySummary {
    display: grid;
    gap: 8px;
    padding: 14px;
    border-radius: var(--el-border-radius-base);
    background: var(--el-fill-color-lighter);

    .summaryRow {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 13px;

      span:first-child { color: var(--el-text-color-secondary); }
      .expectedAmount { color: var(--el-color-primary); font-size: 18px; font-variant-numeric: tabular-nums; }
      .orderCode { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 700; }
    }
  }

  .proofPanel {
    display: grid;
    gap: 8px;
    padding: 12px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: var(--el-border-radius-base);

    .proofTitle { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 600; }
    .proofPlaceholder { margin: 0; color: var(--el-text-color-secondary); font-size: 13px; line-height: 1.6; }
    .proofLink {
      display: flex;
      justify-content: center;
      img { max-width: 100%; max-height: 260px; border-radius: var(--el-border-radius-base); object-fit: contain; }
    }
  }

  .verifyCheckBox {
    display: grid;
    gap: 10px;
    .verifyLabel { font-size: 13px; color: var(--el-text-color-primary); }
  }
}

.dialogFooter { display: flex; justify-content: flex-end; gap: 10px; }
</style>
