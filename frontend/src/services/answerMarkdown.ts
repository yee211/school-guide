import { marked } from 'marked'
import DOMPurify from 'dompurify'
import type { ChatSource } from '../types/chat'

marked.setOptions({ gfm: true, breaks: true })
const cache = new Map<string, string>()

export function renderAnswer(content: string, sources?: ChatSource[]): string {
  if (!content) return ''
  const key = JSON.stringify([content, sources ?? null])
  const cached = cache.get(key)
  if (cached !== undefined) return cached
  const root = document.createElement('div')
  root.innerHTML = DOMPurify.sanitize(marked.parse(content, { async: false }))
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    // Citation-like examples in code and existing links must remain unchanged.
    if (!node.parentElement?.closest('pre, code, a')) nodes.push(node)
  }
  for (const node of nodes) {
    const matches = [...(node.textContent ?? '').matchAll(/\[资料\s*(\d+)\]/g)]
    if (!matches.length) continue
    const fragment = document.createDocumentFragment()
    const value = node.textContent ?? ''
    let start = 0
    for (const match of matches) {
      fragment.append(value.slice(start, match.index))
      const id = Number(match[1])
      const targets = sources?.filter(source => source.citation_ids?.includes(id)) ?? []
      if (targets.length) {
        for (const source of targets) {
          const button = document.createElement('button')
          button.type = 'button'
          button.className = 'citation'
          button.dataset.citationId = String(id)
          button.dataset.source = source.source
          button.textContent = String(id)
          button.title = source.title
          button.setAttribute('aria-label', `查看资料 ${id}：${source.title}`)
          fragment.append(button)
        }
      } else {
        const label = document.createElement('span')
        label.className = 'citation citation-unavailable'
        label.textContent = String(id)
        label.title = sources === undefined ? '资料正在加载' : '此引用没有来源映射，请查看下方参考资料或重新生成回答'
        label.setAttribute('aria-label', `资料 ${id}：${label.title}`)
        fragment.append(label)
      }
      start = match.index! + match[0].length
    }
    fragment.append(value.slice(start))
    node.replaceWith(fragment)
  }
  const html = root.innerHTML
  if (cache.size >= 100) cache.clear()
  cache.set(key, html)
  return html
}
