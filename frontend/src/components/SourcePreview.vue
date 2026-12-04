<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { FileText, X } from 'lucide-vue-next'

const props = defineProps<{ source: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const title = ref('资料原文')
const content = ref('')
const pending = ref(true)
const error = ref('')
const truncated = ref(false)
const controller = new AbortController()
const html = computed(() => DOMPurify.sanitize(marked.parse(content.value, { gfm: true, breaks: true }) as string))

function onDialogClick(event: MouseEvent) {
  if (event.target === dialog.value) {
    dialog.value?.close()
  }
}

onMounted(async () => {
  dialog.value?.showModal()
  try {
    const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
    const response = await fetch(`${base}/knowledge/source?source=${encodeURIComponent(props.source)}`, {
      signal: controller.signal,
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : '资料暂时无法预览')
    const labels: Record<string, string> = { school_overview: '学校概况', school_life: '校园生活', library: '图书馆服务' }
    title.value = labels[data.title] ?? data.title
    content.value = data.content
    truncated.value = data.truncated
  } catch (cause) {
    if (!controller.signal.aborted) error.value = cause instanceof Error ? cause.message : '资料暂时无法预览'
  } finally {
    pending.value = false
  }
})
onUnmounted(() => controller.abort())
</script>

<template>
  <dialog
    ref="dialog"
    class="source-preview"
    aria-labelledby="source-preview-title"
    @click="onDialogClick"
    @close="emit('close')"
  >
    <div class="dialog-surface">
      <header class="dialog-header">
        <div class="dialog-title-wrap">
          <div class="dialog-icon" aria-hidden="true">
            <FileText :size="18" />
          </div>
          <div class="dialog-titles">
            <h2 id="source-preview-title">{{ title }}</h2>
            <p class="source-path">{{ source }}</p>
          </div>
        </div>
        <button class="dialog-close-btn" type="button" autofocus aria-label="关闭资料预览" @click="dialog?.close()">
          <X :size="18" aria-hidden="true" />
        </button>
      </header>
      <div class="dialog-body">
        <div v-if="pending" class="dialog-status" role="status">
          <div class="m3-linear-progress" aria-hidden="true"><span></span></div>
          <p>正在读取资料…</p>
        </div>
        <p v-else-if="error" class="dialog-error" role="alert">{{ error }}</p>
        <template v-else>
          <p v-if="truncated" class="dialog-banner" role="status">资料较长，当前展示前 60,000 个字符。</p>
          <article class="markdown-body" v-html="html"></article>
        </template>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.source-preview {
  width: min(860px, calc(100vw - 32px));
  max-height: 86vh;
  padding: 0;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--md-sys-shape-extra-large);
  color: var(--md-sys-color-on-surface);
  background: var(--md-sys-color-surface-container-low);
  box-shadow: var(--md-sys-elevation-3);
  overflow: hidden;
}

.source-preview::backdrop {
  background: var(--md-sys-color-scrim);
}

.dialog-surface {
  display: flex;
  flex-direction: column;
  max-height: 86vh;
}

.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 24px;
  border-bottom: 1px solid var(--md-sys-color-outline-variant);
  background: var(--md-sys-color-surface-container);
}

.dialog-title-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.dialog-icon {
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  display: grid;
  place-items: center;
  border-radius: var(--md-sys-shape-medium);
  color: var(--md-sys-color-on-primary-container);
  background: var(--md-sys-color-primary-container);
}

.dialog-titles {
  min-width: 0;
}

h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 500;
  color: var(--md-sys-color-on-surface);
  overflow-wrap: anywhere;
}

.source-path {
  margin: 2px 0 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.dialog-close-btn {
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: var(--md-sys-shape-full);
  color: var(--md-sys-color-on-surface-variant);
  background: transparent;
  cursor: pointer;
  transition: background-color var(--md-sys-motion-fast) var(--md-sys-motion-easing);
}

.dialog-close-btn:hover {
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface);
}

.dialog-close-btn:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

.dialog-close-btn svg {
  pointer-events: none;
}

.dialog-body {
  padding: 20px 24px 24px;
  overflow-y: auto;
}

.dialog-status {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 14px;
}

.dialog-status p {
  margin: 0;
}

.m3-linear-progress {
  position: relative;
  height: 4px;
  width: 100%;
  overflow: hidden;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container-highest);
}

.m3-linear-progress span {
  position: absolute;
  inset: 0;
  width: 45%;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-primary);
  animation: m3-indeterminate 1.2s infinite var(--md-sys-motion-easing);
}

@keyframes m3-indeterminate {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(260%);
  }
}

.dialog-error {
  margin: 0;
  padding: 12px 16px;
  border-radius: var(--md-sys-shape-medium);
  color: var(--md-sys-color-on-error-container);
  background: var(--md-sys-color-error-container);
  font-size: 14px;
}

.dialog-banner {
  margin: 0 0 14px;
  padding: 10px 14px;
  border-radius: var(--md-sys-shape-medium);
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
  font-size: 13px;
}

article {
  overflow-wrap: anywhere;
}

article :deep(table) {
  display: block;
  max-width: 100%;
  overflow-x: auto;
}
</style>
