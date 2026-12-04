<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ArrowUp,
  BookOpen,
  Bot,
  Check,
  ChevronRight,
  Copy,
  LayoutGrid,
  Menu,
  Moon,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Sun,
  Trash2,
  X,
} from 'lucide-vue-next'
import { renderAnswer } from '../services/answerMarkdown'
import { askSchoolAssistantStream } from '../services/chat'
import type { ChatMessage, HistoryTurn } from '../types/chat'
import KnowledgeExplorer from './KnowledgeExplorer.vue'
import SourcePreview from './SourcePreview.vue'
import { knowledgeModules, type KnowledgeModuleId } from '../data/knowledgeModules'

defineOptions({ name: 'SchoolAssistant' })

function openCitation(event: MouseEvent, message: ChatMessage) {
  const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button.citation') : null
  if (!target) return
  const source = message.sources?.find(
    (source) => source.source === target.dataset.source && source.citation_ids?.includes(Number(target.dataset.citationId)),
  )
  if (source) previewSource.value = source.source
}

const STORAGE_KEY = 'school_assistant_chat_history'
const THEME_STORAGE_KEY = 'school_assistant_theme'
const INITIAL_GREETING =
  '你好，我是长工小助手！你可以问我关于长沙工业学院的学校概况、专业设置、录取分数线、招生计划、学费或校园生活等问题。'

let id = 0

function createInitialGreeting(): ChatMessage {
  return {
    id: ++id,
    role: 'assistant',
    content: INITIAL_GREETING,
    localOnly: true,
  }
}

const messages = ref<ChatMessage[]>([createInitialGreeting()])
const activeModuleId = ref<KnowledgeModuleId>('overview')
const browsingKnowledge = ref(false)
const hasConversation = computed(() => messages.value.some((message) => !message.localOnly))
const showKnowledge = computed(() => browsingKnowledge.value || !hasConversation.value)
const previewSource = ref<string | null>(null)
const input = ref('')
const loading = ref(false)
const mobileMenuOpen = ref(false)
const messageList = ref<HTMLElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const abortController = ref<AbortController | null>(null)
const copiedId = ref<number | null>(null)
const theme = ref<'light' | 'dark'>(
  document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
)
let copyTimer: number | undefined

function toggleTheme() {
  const next = theme.value === 'dark' ? 'light' : 'dark'
  theme.value = next
  document.documentElement.dataset.theme = next
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next)
  } catch {
    // ignore storage errors
  }
}

// 每次请求携带的对话历史条数上限（约 5 轮），控制 token 用量
const MAX_HISTORY = 10

onMounted(() => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as ChatMessage[]
      if (Array.isArray(parsed) && parsed.length > 0) {
        messages.value = parsed
          .filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string')
          .map((m, index) => ({ ...m, id: index + 1 }))
        id = messages.value.length
        scrollToBottom()
      }
    }
  } catch {
    // ignore
  }
})

let persistTimer: number | undefined
function persistMessages() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.value))
  } catch {
    /* storage unavailable */
  }
}
watch(
  messages,
  () => {
    if (persistTimer !== undefined) return
    persistTimer = window.setTimeout(() => {
      persistTimer = undefined
      persistMessages()
    }, 250)
  },
  { deep: true },
)

function selectModule(moduleId: KnowledgeModuleId) {
  activeModuleId.value = moduleId
  browsingKnowledge.value = true
  mobileMenuOpen.value = false
  nextTick(() => messageList.value?.scrollTo({ top: 0 }))
}

function resumeConversation() {
  browsingKnowledge.value = false
  scrollToBottom()
}

onUnmounted(() => {
  stopGeneration()
  if (copyTimer) clearTimeout(copyTimer)
  if (persistTimer !== undefined) clearTimeout(persistTimer)
  persistMessages()
})

function scrollToBottom() {
  if (showKnowledge.value) return
  nextTick(() => messageList.value?.scrollTo({ top: messageList.value.scrollHeight, behavior: 'smooth' }))
}

function autoResize() {
  nextTick(() => {
    const el = textareaRef.value
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 32), 140)}px`
  })
}

function stopGeneration() {
  if (abortController.value) {
    abortController.value.abort()
    abortController.value = null
    if (messages.value[messages.value.length - 1]?.role === 'user') {
      messages.value.push({ id: ++id, role: 'assistant', content: '已停止生成，可点击重新生成。' })
    }
  }
  loading.value = false
}

function clearChat() {
  if (loading.value) {
    stopGeneration()
  }
  messages.value = [createInitialGreeting()]
  browsingKnowledge.value = false
  activeModuleId.value = 'overview'
  input.value = ''
  autoResize()
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* 存储不可用时仍可新建对话 */
  }
  mobileMenuOpen.value = false
}

async function copyMessage(content: string, msgId: number) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(content)
    } else {
      const field = document.createElement('textarea')
      field.value = content
      field.style.position = 'fixed'
      field.style.opacity = '0'
      document.body.appendChild(field)
      field.select()
      try {
        if (!document.execCommand('copy')) throw new Error('复制失败')
      } finally {
        field.remove()
        textareaRef.value?.focus()
      }
    }
    copiedId.value = msgId
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => {
      copiedId.value = null
    }, 2000)
  } catch {
    // fallback
  }
}

async function regenerateLast() {
  if (loading.value || messages.value.length === 0) return
  const lastUserIndex = [...messages.value].reverse().findIndex((m) => m.role === 'user')
  if (lastUserIndex === -1) return
  const actualIndex = messages.value.length - 1 - lastUserIndex
  const lastQuestion = messages.value[actualIndex].content
  messages.value = messages.value.slice(0, actualIndex)
  sendMessage(lastQuestion)
}

async function sendMessage(text = input.value) {
  const question = text.trim()
  if (!question || loading.value) return
  browsingKnowledge.value = false

  // 截取最近的对话历史（不含本条），供后端做多轮上下文
  const history: HistoryTurn[] = messages.value
    .filter((message) => !message.localOnly)
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: Array.from(m.content).slice(0, 5000).join('') }))

  messages.value.push({ id: ++id, role: 'user', content: question })
  input.value = ''
  autoResize()
  mobileMenuOpen.value = false
  loading.value = true
  scrollToBottom()

  const assistantId = ++id
  let started = false
  const controller = new AbortController()
  abortController.value = controller

  try {
    await askSchoolAssistantStream(
      question,
      history,
      {
        onDelta: (delta) => {
          if (controller.signal.aborted) return
          if (!started) {
            messages.value.push({ id: assistantId, role: 'assistant', content: delta })
            started = true
          } else {
            const msg = messages.value.find((m) => m.id === assistantId)
            if (msg) msg.content += delta
          }
          scrollToBottom()
        },
        onDone: (sources) => {
          if (controller.signal.aborted) return
          const msg = messages.value.find((m) => m.id === assistantId)
          if (msg) msg.sources = sources
        },
        onError: (err) => {
          if (controller.signal.aborted) return
          const msg = messages.value.find((m) => m.id === assistantId)
          if (msg) {
            msg.content += `${msg.content ? '\n\n' : ''}⚠️ ${err}，回答未完成，请重试。`
          } else {
            messages.value.push({ id: assistantId, role: 'assistant', content: err })
          }
        },
      },
      controller.signal,
    )
  } catch (error: any) {
    if (controller.signal.aborted || error?.name === 'AbortError') {
      return
    }
    const fallback = error instanceof Error ? error.message : '抱歉，回答生成失败，请稍后重试。'
    const msg = messages.value.find((m) => m.id === assistantId)
    if (msg) {
      msg.content += `${msg.content ? '\n\n' : ''}⚠️ ${fallback}，回答未完成，请重试。`
    } else {
      messages.value.push({ id: assistantId, role: 'assistant', content: fallback })
    }
  } finally {
    if (abortController.value === controller) {
      loading.value = false
      abortController.value = null
      scrollToBottom()
    }
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    sendMessage()
  }
}
</script>

<template>
  <main class="app-shell">
    <aside class="sidebar" :class="{ open: mobileMenuOpen }" aria-label="导航抽屉">
      <button class="mobile-close" type="button" aria-label="关闭菜单" @click="mobileMenuOpen = false">
        <X :size="20" aria-hidden="true" />
      </button>

      <div class="brand">
        <img src="/school-logo.png" alt="长沙工业学院校徽与校名" />
      </div>

      <div class="sidebar-actions">
        <button class="new-chat-btn" type="button" @click="clearChat">
          <Plus :size="18" aria-hidden="true" />
          <span>新建对话</span>
        </button>
      </div>

      <section class="side-intro">
        <p class="eyebrow">CAMPUS AI GUIDE</p>
        <h1>校园智答</h1>
        <p>按模块了解学校、招生与校园生活，回答基于现有知识库资料。</p>
      </section>

      <section class="quick-section" aria-label="快速了解">
        <p class="section-label">快速了解</p>
        <button
          v-for="item in knowledgeModules"
          :key="item.id"
          class="quick-link"
          type="button"
          :aria-pressed="showKnowledge && activeModuleId === item.id"
          @click="selectModule(item.id)"
        >
          <component :is="item.icon" :size="18" aria-hidden="true" />
          <span>{{ item.label }}</span>
          <ChevronRight :size="16" class="quick-arrow" aria-hidden="true" />
        </button>
      </section>

      <div class="sidebar-footer">
        <div class="sidebar-status-pill">
          <span class="status-dot" aria-hidden="true"></span>
          <span>基于校园知识库回答</span>
        </div>
      </div>
    </aside>

    <div v-if="mobileMenuOpen" class="overlay" @click="mobileMenuOpen = false"></div>

    <section class="chat-panel">
      <header class="topbar">
        <button class="menu-button" type="button" aria-label="打开菜单" @click="mobileMenuOpen = true">
          <Menu :size="20" aria-hidden="true" />
        </button>
        <div class="assistant-title">
          <div class="avatar"><Bot :size="20" aria-hidden="true" /></div>
          <div>
            <strong>长工小助手</strong>
            <span><i aria-hidden="true"></i> 在线</span>
          </div>
        </div>
        <div class="topbar-right">
          <button v-if="!showKnowledge" class="topbar-action-btn" type="button" @click="selectModule(activeModuleId)">
            <LayoutGrid :size="15" aria-hidden="true" />
            <span>知识分类</span>
          </button>
          <button
            v-if="messages.length > 0"
            class="topbar-action-btn danger"
            type="button"
            title="清空对话"
            aria-label="清空对话"
            @click="clearChat"
          >
            <Trash2 :size="15" aria-hidden="true" />
            <span>清空</span>
          </button>
          <button
            class="icon-btn"
            type="button"
            :aria-label="theme === 'dark' ? '切换为浅色主题' : '切换为深色主题'"
            :title="theme === 'dark' ? '切换为浅色主题' : '切换为深色主题'"
            @click="toggleTheme"
          >
            <Sun v-if="theme === 'dark'" :size="18" aria-hidden="true" />
            <Moon v-else :size="18" aria-hidden="true" />
          </button>
          <div class="topbar-tag">
            <Sparkles :size="14" aria-hidden="true" />
            <span>AI 智能问答</span>
          </div>
        </div>
      </header>

      <div ref="messageList" class="messages">
        <KnowledgeExplorer
          v-if="showKnowledge"
          :active-id="activeModuleId"
          :disabled="loading"
          :has-conversation="hasConversation"
          @select="selectModule"
          @ask="sendMessage"
          @resume="resumeConversation"
          @preview="previewSource = $event"
        />

        <template v-else>
          <article v-for="(message, index) in messages" :key="message.id" class="message" :class="message.role">
            <div v-if="message.role === 'assistant'" class="message-avatar"><Bot :size="18" aria-hidden="true" /></div>
            <div class="message-body">
              <!-- 用户消息展示纯文本，助手消息展示 Markdown 富文本 -->
              <div v-if="message.role === 'user'" class="bubble user-bubble">{{ message.content }}</div>
              <div
                v-else
                class="bubble assistant-bubble markdown-body"
                v-html="renderAnswer(message.content, message.sources)"
                @click="openCitation($event, message)"
              ></div>

              <!-- 参考资料卡片 -->
              <div v-if="message.sources?.length" class="sources">
                <span>参考资料</span>
                <button
                  v-for="source in message.sources"
                  :key="source.source"
                  class="source-chip"
                  type="button"
                  :aria-label="`查看资料：${source.title}`"
                  @click="previewSource = source.source"
                >
                  <BookOpen :size="13" aria-hidden="true" />
                  <span v-if="source.citation_ids?.length">[{{ source.citation_ids.join(', ') }}]</span>
                  {{ source.title }}
                </button>
              </div>

              <!-- 助手消息底部操作栏（复制、重新生成） -->
              <div v-if="message.role === 'assistant'" class="message-actions">
                <button
                  class="action-btn"
                  type="button"
                  :title="copiedId === message.id ? '已复制' : '复制回答'"
                  @click="copyMessage(message.content, message.id)"
                >
                  <Check v-if="copiedId === message.id" :size="13" aria-hidden="true" />
                  <Copy v-else :size="13" aria-hidden="true" />
                  <span>{{ copiedId === message.id ? '已复制' : '复制' }}</span>
                </button>

                <button
                  v-if="index === messages.length - 1 && !loading && !message.localOnly"
                  class="action-btn"
                  type="button"
                  title="重新生成回答"
                  @click="regenerateLast"
                >
                  <RotateCcw :size="13" aria-hidden="true" />
                  <span>重新生成</span>
                </button>
              </div>
            </div>
          </article>

          <article v-if="loading && messages[messages.length - 1]?.role !== 'assistant'" class="message assistant">
            <div class="message-avatar"><Bot :size="18" aria-hidden="true" /></div>
            <div class="typing" role="status" aria-label="正在思考"><span></span><span></span><span></span></div>
          </article>
        </template>
      </div>

      <footer class="composer-wrap">
        <div class="composer">
          <textarea
            ref="textareaRef"
            v-model="input"
            rows="1"
            maxlength="5000"
            placeholder="输入你想了解的问题…（Shift+Enter 换行）"
            aria-label="向长工小助手提问"
            @input="autoResize"
            @keydown="handleKeydown"
          ></textarea>

          <!-- 流式生成中显示停止按钮，否则显示发送按钮 -->
          <button
            v-if="loading"
            class="stop-button"
            type="button"
            aria-label="停止生成"
            title="停止生成"
            @click="stopGeneration"
          >
            <Square :size="16" aria-hidden="true" />
          </button>
          <button
            v-else
            class="send-button"
            :disabled="!input.trim()"
            type="button"
            aria-label="发送消息"
            title="发送消息"
            @click="sendMessage()"
          >
            <ArrowUp :size="20" aria-hidden="true" />
          </button>
        </div>
        <p class="composer-disclaimer">内容由 AI 生成，重要信息请以学校官方发布为准</p>
      </footer>
    </section>
    <SourcePreview v-if="previewSource" :key="previewSource" :source="previewSource" @close="previewSource = null" />
  </main>
</template>
