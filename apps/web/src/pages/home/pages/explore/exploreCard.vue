<template>
  <button class="exploreCard" type="button" :aria-label="`查看作品：${item.title}，作者 ${item.author.name}`">
    <img v-if="resolvedCoverUrl && !coverFailed" class="cardCover" :src="resolvedCoverUrl" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" @error="coverFailed = true" />
    <span v-else class="cardFallback" :style="fallbackStyle" aria-hidden="true">
      <span class="fallbackMark">{{ fallbackInitial }}</span>
    </span>
    <span class="cardShade" />
    <span class="cardFooter">
      <span class="cardInfo">
        <span class="authorName">{{ item.author.name }}</span>
        <strong class="projectTitle">{{ item.title }}</strong>
      </span>
      <span class="cardStats">
        <span :aria-label="`${item.likeCount} 次点赞`"><icon-heart :size="14" aria-hidden="true" />{{ item.likeCount }}</span>
      </span>
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { ExploreProject } from "@toonforge/server/channel";
import { publicWeb } from "@/stores/multiTenant";

const props = defineProps<{ item: ExploreProject }>();
const coverFailed = ref(false);
const palettes = [
  "linear-gradient(135deg, #1e293b 0%, #3b0764 55%, #0f172a 100%)",
  "linear-gradient(135deg, #0f172a 0%, #1d4ed8 55%, #082f49 100%)",
  "linear-gradient(135deg, #18181b 0%, #be123c 55%, #312e81 100%)",
  "linear-gradient(135deg, #064e3b 0%, #0f766e 55%, #1e1b4b 100%)",
  "linear-gradient(135deg, #312e81 0%, #6d28d9 55%, #1e293b 100%)",
];

const resolvedCoverUrl = computed(() => {
  const url = props.item.coverUrl?.trim() ?? "";
  if (!url) return "";
  if (publicWeb.value && /^https:\/\/[^/]*(?:volces\.com|toonflow\.net)\//i.test(url)) {
    return `/api/channel/community/coverProxy?url=${encodeURIComponent(url)}`;
  }
  return url;
});

const fallbackStyle = computed(() => {
  let hash = 0;
  const seed = props.item.id || props.item.title;
  for (let i = 0; i < seed.length; i++) hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  return { background: palettes[Math.abs(hash) % palettes.length] };
});

const fallbackInitial = computed(() => Array.from(props.item.title.trim())[0]?.toUpperCase() || "T");

watch(() => props.item.coverUrl, () => { coverFailed.value = false; });
</script>

<style lang="scss" scoped>
.exploreCard {
  position: relative;
  width: 100%;
  min-width: 0;
  aspect-ratio: 3 / 2;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: calc(var(--ui-radius) * 2);
  background: var(--el-fill-color-light);
  color: white;
  font: inherit;
  text-align: start;
  cursor: pointer;

  // 与探索面板内按钮的焦点样式一致，避免两处样式按加载顺序互相覆盖。
  &:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 3px; }

  .cardCover, .cardFallback, .cardShade {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .cardCover { object-fit: cover; }
  .cardFallback {
    display: grid;
    place-items: center;
    .fallbackMark {
      font-size: 44px;
      font-weight: 700;
      opacity: 0.22;
      letter-spacing: 0.04em;
    }
  }
  .cardShade { background: linear-gradient(180deg, transparent 30%, rgb(0 0 0 / 78%)); }

  .cardFooter {
    position: absolute;
    right: 12px;
    bottom: 14px;
    left: 12px;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;

    .cardInfo {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 6px;
      min-width: 0;

      .authorName, .projectTitle { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .authorName { font-size: 12px; opacity: 0.85; }
      .projectTitle { font-size: 14px; line-height: 1.5; }
    }

    .cardStats {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 5px;
      font-size: 11px;

      > span {
        display: flex;
        align-items: center;
        gap: 4px;
      }
    }
  }
}
</style>
