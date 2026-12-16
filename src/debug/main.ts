import '../index.css'
import { createFile } from '../core/operations'
import type { Segment } from '../core/model'
import { createEditorStore } from '../store/editorStore'
import { createActions, hydrateImages, noteBackspaceListener, padImages, skipPadding } from '../components/contentEditor'
import { unitText } from '../components/editorIndent'
import { lineHeightOf } from '../components/nodeAppearance'

/** 開發用：在 Safari 上記錄編輯區收到的輸入事件、讀回的文字與備註行底色 */
const INITIAL: Segment[] = [{ type: 'text', text: '標題\n> <span style="color:#e53e3e">asbd</span> ckck\n>' }]
const FONT_SIZE = 16

const app = document.getElementById('debug')!
app.className = 'p-4 font-sans text-ink'
app.innerHTML = `
  <h1 class="mb-2 text-lg font-bold">Sprout 編輯區診斷</h1>
  <p class="mb-2 text-sm text-muted">在下方編輯框操作，每次輸入都會記錄在最下面。</p>
  <div data-editor class="mb-3 box-border min-h-24 rounded-md border border-accent bg-white px-2 py-1 whitespace-pre-wrap outline-none select-text" contenteditable spellcheck="false"></div>
  <div class="mb-3 flex gap-2">
    <button data-copy class="rounded-md border border-line px-3 py-1">複製記錄</button>
    <button data-reset class="rounded-md border border-line px-3 py-1">重設內容</button>
  </div>
  <pre data-log class="text-xs whitespace-pre-wrap [overflow-wrap:anywhere]"></pre>
`
const editor = app.querySelector<HTMLElement>('[data-editor]')!
const logView = app.querySelector<HTMLElement>('[data-log]')!
editor.style.fontSize = `${FONT_SIZE}px`
editor.style.lineHeight = `${lineHeightOf(FONT_SIZE)}px`

const lines: string[] = [`UA: ${navigator.userAgent}`]
const log = (line: string) => {
  lines.push(line)
  logView.textContent = lines.join('\n')
}
const show = (text: string) => JSON.stringify(text)

const store = createEditorStore(createFile('診斷'))
const actions = createActions(
  () => {},
  false,
  store,
  async () => undefined,
  async () => '',
  () => {},
  () => {},
)
actions.attach(editor)

/** 編輯區目前的文字與每一行備註底色（由編輯區的 background 樣式讀出） */
const snapshot = (label: string) => {
  log(`${label} 文字：${show(unitText(editor))}`)
  log(`  底色位置：${editor.style.backgroundPosition || '（無）'}`)
  log(`  底色大小：${editor.style.backgroundSize || '（無）'}`)
}

const reset = () => {
  actions.reset(INITIAL)
  hydrateImages(editor, async () => undefined)
  padImages(editor)
  snapshot('重設')
}

const onBeforeInput = noteBackspaceListener(actions)
editor.addEventListener('beforeinput', (e) => {
  const before = unitText(editor)
  onBeforeInput(e)
  log(
    `beforeinput ${e.inputType} data=${show(e.data ?? '')} isComposing=${e.isComposing} cancelable=${e.cancelable} 程式攔下=${e.defaultPrevented}`,
  )
  if (e.defaultPrevented && unitText(editor) !== before) snapshot('  攔下後')
})
editor.addEventListener('input', (e) => {
  actions.update()
  snapshot(`input ${(e as InputEvent).inputType}`)
})
editor.addEventListener('compositionstart', () => log('compositionstart'))
editor.addEventListener('compositionend', (e) => log(`compositionend data=${show(e.data)}`))
editor.addEventListener('keydown', (e) => {
  log(`keydown key=${show(e.key)} isComposing=${e.isComposing}`)
  if (e.isComposing) return
  if (!e.shiftKey) skipPadding(e.key)
  if (e.key === 'Enter') {
    e.preventDefault()
    actions.newLine(true)
    snapshot('  換行後')
  }
  if (e.key === 'Tab') e.preventDefault()
})
document.addEventListener('selectionchange', actions.saveSelection)

app.querySelector('[data-copy]')!.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(lines.join('\n'))
    log('（已複製記錄）')
  } catch (error) {
    log(`（複製失敗：${String(error)}）`)
  }
})
app.querySelector('[data-reset]')!.addEventListener('click', reset)

reset()
