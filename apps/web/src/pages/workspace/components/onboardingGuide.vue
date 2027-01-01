<template>
  <div class="onboardingLayer">
    <aside v-if="cardVisible" class="quickCard" aria-label="三步快速入门">
      <div class="quickCardHeader">
        <strong>三步快速入门</strong>
        <div class="headerActions">
          <el-button link size="small" type="primary" @click="openTutorial">详细教程</el-button>
          <el-button link size="small" aria-label="收起引导卡片" @click="dismissCard">收起</el-button>
        </div>
      </div>
      <ol class="stepList">
        <li>
          <span class="stepNum">1</span>
          <span>点底部工具栏 <strong>「+ 添加节点」</strong>，放入 <strong>文本</strong>、<strong>图片生成</strong> 或 <strong>视频生成</strong> 节点。</span>
        </li>
        <li>
          <span class="stepNum">2</span>
          <span>按住素材节点<strong>右侧圆点</strong>，拖动连线到生成节点<strong>左侧圆点</strong>作为参考。</span>
        </li>
        <li>
          <span class="stepNum">3</span>
          <span>在生成节点选择模型与时长，点击 <strong>「生成」</strong>，成品自动出现在右侧并按用量扣费。</span>
        </li>
      </ol>
      <p v-if="publicWeb" class="quickCardHint">完整 AI Agent 自动创作可在左下角菜单下载桌面客户端使用。</p>
    </aside>

    <el-button v-else class="reopenChip" size="small" plain @click="restoreCard">入门引导</el-button>

    <el-dialog
      v-model="dialogVisible"
      title="ToonForge 新手教程"
      width="min(620px, calc(100vw - 32px))"
      alignCenter
      appendToBody
      :closeOnClickModal="true"
      @closed="markDone">
      <div class="tutorialBody">
        <div class="stepTabs" role="tablist" aria-label="教程步骤">
          <button
            v-for="(step, index) in steps"
            :key="step.title"
            type="button"
            class="stepTab"
            :class="{ active: currentStep === index }"
            :aria-selected="currentStep === index"
            @click="currentStep = index">
            <span class="tabBadge">{{ index + 1 }}</span>
            <span>{{ step.shortTitle }}</span>
          </button>
        </div>

        <section class="stepPanel">
          <div class="flowVisual" aria-hidden="true">
            <template v-for="(node, idx) in activeStep.flow" :key="node">
              <span class="flowNode" :class="{ highlight: idx === activeStep.highlightIndex }">{{ node }}</span>
              <span v-if="idx < activeStep.flow.length - 1" class="flowArrow">→</span>
            </template>
          </div>
          <h3>{{ activeStep.title }}</h3>
          <p class="stepDesc">{{ activeStep.description }}</p>
          <ul class="stepTips">
            <li v-for="tip in activeStep.tips" :key="tip">{{ tip }}</li>
          </ul>
        </section>
      </div>
      <template #footer>
        <div class="tutorialFooter">
          <el-button text @click="skipTutorial">跳过教程</el-button>
          <div class="footerNav">
            <el-button v-if="currentStep > 0" @click="currentStep -= 1">上一步</el-button>
            <el-button v-if="currentStep < steps.length - 1" type="primary" @click="currentStep += 1">下一步</el-button>
            <el-button v-else type="primary" @click="skipTutorial">开始创作</el-button>
          </div>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { publicWeb } from "@/stores/multiTenant";

const tutorialStorageKey = "toonforge:onboardingDone:v1";
const cardStorageKey = "toonforge:onboardingCardHidden:v1";

const cardVisible = ref(true);
const dialogVisible = ref(false);
const currentStep = ref(0);

const steps = [
  {
    shortTitle: "添加节点",
    title: "第 1 步：区分「素材节点」和「生成节点」",
    flow: ["文本 / 图片", "+", "图片生成 / 视频生成"],
    highlightIndex: 2,
    description: "「文本」「图片」只用来存放你的剧本和参考图，它们本身不会调用 AI。要出图或出视频，需要点底部工具栏的「+」添加「图片生成」或「视频生成」节点。",
    tips: [
      "在画布空白处滚动鼠标滚轮可缩放，按住空格或切换到抓手工具可拖动画布。",
      "已有文本或图片素材时，点击节点右下角「编辑」可随时修改内容。",
    ],
  },
  {
    shortTitle: "连线参考",
    title: "第 2 步：把素材连线给生成节点",
    flow: ["角色图 / 剧本", "拖线连接", "视频生成节点"],
    highlightIndex: 1,
    description: "把鼠标移到「文本」或「图片」节点边缘，按住右侧的小圆点向右拖出一条线，松开连接到「视频生成」或「图片生成」节点左侧的圆点上。",
    tips: [
      "连上参考图后，AI 会保持角色外观与画面风格一致。",
      "也可以不连线，直接在「视频生成」或「图片生成」节点的输入框里写提示词。",
    ],
  },
  {
    shortTitle: "选模型生成",
    title: "第 3 步：选择模型、点击生成并及时下载",
    flow: ["选择模型与时长", "点击生成", "下载成品视频"],
    highlightIndex: 1,
    description: "在生成节点中选好模型（例如高清出图 / H3 视频）、画面比例和时长，点击「生成」即可自动出片并按实际用量从账户余额扣费。",
    tips: [
      "生成视频按秒计费，建议先用 5 秒预览效果满意后再做长镜头。",
      "云端图片、视频、音频仅保留 7 天，满意的成品请及时点击下载保存到本地。",
    ],
  },
];

const activeStep = computed(() => steps[currentStep.value]!);

function markDone() {
  try { localStorage.setItem(tutorialStorageKey, "1"); } catch { /* 忽略存储受限。 */ }
}

function skipTutorial() {
  markDone();
  dialogVisible.value = false;
}

function dismissCard() {
  cardVisible.value = false;
  try { localStorage.setItem(cardStorageKey, "1"); } catch { /* 忽略存储受限。 */ }
}

function restoreCard() {
  cardVisible.value = true;
  try { localStorage.removeItem(cardStorageKey); } catch { /* 忽略存储受限。 */ }
}

function openTutorial() {
  currentStep.value = 0;
  dialogVisible.value = true;
}

onMounted(() => {
  try {
    cardVisible.value = localStorage.getItem(cardStorageKey) !== "1";
    if (localStorage.getItem(tutorialStorageKey) !== "1") {
      dialogVisible.value = true;
    }
  } catch {
    cardVisible.value = true;
  }
});

defineExpose({ openTutorial });
</script>

<style lang="scss" scoped>
.onboardingLayer {
  pointer-events: none;

  .quickCard {
    position: fixed;
    top: 68px;
    left: 16px;
    z-index: 12;
    width: min(300px, calc(100vw - 32px));
    padding: 14px 16px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: calc(var(--ui-radius) * 1.5);
    background: color-mix(in srgb, var(--el-bg-color-overlay) 92%, transparent);
    backdrop-filter: blur(10px);
    box-shadow: var(--el-box-shadow-light);
    pointer-events: auto;

    .quickCardHeader {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 10px;
      font-size: 14px;
      color: var(--el-text-color-primary);

      .headerActions {
        display: flex;
        align-items: center;
        gap: 6px;
      }
    }

    .stepList {
      display: grid;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;

      li {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        font-size: 12px;
        line-height: 1.55;
        color: var(--el-text-color-regular);

        strong { color: var(--el-text-color-primary); }
      }

      .stepNum {
        display: inline-flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        margin-top: 1px;
        border-radius: 50%;
        background: var(--el-color-primary-light-9);
        color: var(--el-color-primary);
        font-size: 11px;
        font-weight: 700;
      }
    }

    .quickCardHint {
      margin: 10px 0 0;
      padding-top: 8px;
      border-top: 1px solid var(--el-border-color-lighter);
      font-size: 11px;
      line-height: 1.5;
      color: var(--el-text-color-secondary);
    }
  }

  .reopenChip {
    position: fixed;
    top: 68px;
    left: 16px;
    z-index: 12;
    pointer-events: auto;
  }
}

.tutorialBody {
  display: grid;
  gap: 18px;

  .stepTabs {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;

    .stepTab {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 10px 8px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: var(--el-border-radius-base);
      background: var(--el-fill-color-blank);
      color: var(--el-text-color-regular);
      font: inherit;
      font-size: 13px;
      cursor: pointer;

      &.active {
        border-color: var(--el-color-primary);
        background: var(--el-color-primary-light-9);
        color: var(--el-color-primary);
        font-weight: 600;
      }

      .tabBadge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: var(--el-fill-color);
        font-size: 12px;
      }

      &.active .tabBadge {
        background: var(--el-color-primary);
        color: #fff;
      }
    }
  }

  .stepPanel {
    display: grid;
    gap: 12px;

    .flowVisual {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 20px 14px;
      border-radius: var(--el-border-radius-base);
      background: var(--el-fill-color-lighter);

      .flowNode {
        padding: 8px 14px;
        border: 1px solid var(--el-border-color);
        border-radius: var(--el-border-radius-base);
        background: var(--el-bg-color-overlay);
        font-size: 13px;
        font-weight: 500;

        &.highlight {
          border-color: var(--el-color-primary);
          background: var(--el-color-primary-light-9);
          color: var(--el-color-primary);
          font-weight: 600;
        }
      }

      .flowArrow {
        color: var(--el-text-color-secondary);
        font-weight: 700;
      }
    }

    h3 { margin: 0; font-size: 16px; color: var(--el-text-color-primary); }
    .stepDesc { margin: 0; font-size: 14px; line-height: 1.7; color: var(--el-text-color-regular); }
    .stepTips {
      display: grid;
      gap: 6px;
      margin: 0;
      padding-left: 18px;
      font-size: 13px;
      line-height: 1.6;
      color: var(--el-text-color-secondary);
    }
  }
}

.tutorialFooter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  .footerNav {
    display: flex;
    gap: 8px;
  }
}
</style>
