import { normalizeContent, textContent } from './content'
import type { Canvas, MindNode, Relation, Segment } from './model'
import { setNote, setNoteType } from './note'
import type { NoteTarget } from './note'
import { NOTE_MARKER, isNoteText } from './noteMarker'
import { updateContent } from './operations'
import { formulaToText, textToFormula } from './plainTextFormula'
import { relationsOf, updateRelation } from './relations'

/** 一行內容（不含換行） */
export type Line = Segment[]

/** 依換行拆成行（公式、圖片留在所在的行） */
export function splitLines(content: Segment[]): Line[] {
  const lines: Line[] = [[]]
  for (const segment of content) {
    if (segment.type !== 'text') {
      lines[lines.length - 1].push(segment)
      continue
    }
    segment.text.split('\n').forEach((part, i) => {
      if (i > 0) lines.push([])
      if (part) lines[lines.length - 1].push({ type: 'text', text: part })
    })
  }
  return lines
}

/** 把行接回內容（行與行之間補換行） */
export function joinLines(lines: Line[]): Segment[] {
  const result: Segment[] = []
  lines.forEach((line, i) => {
    if (i > 0) result.push({ type: 'text', text: '\n' })
    result.push(...line)
  })
  return normalizeContent(result)
}

const firstText = (line: Line) => (line[0]?.type === 'text' ? line[0].text : '')

export const isNoteLine = (line: Line) => isNoteText(firstText(line))

export const isBlankLine = (line: Line) => line.every((segment) => segment.type === 'text' && segment.text.trim() === '')

/** 把第一段文字開頭的 n 個字元換成 replacement */
function replaceStart(line: Line, n: number, replacement: string): Line {
  const [first, ...rest] = line
  if (first !== undefined && first.type !== 'text') return replacement ? [{ type: 'text', text: replacement }, ...line] : line
  const text = replacement + (first?.text ?? '').slice(n)
  return text ? [{ type: 'text', text }, ...rest] : rest
}

/** 內容中是否有備註行 */
export function hasNoteLines(content: Segment[]): boolean {
  return splitLines(content).some(isNoteLine)
}

/**
 * 結束編輯時拆出備註：以 `> ` 開頭的行去掉記號存成備註，不相連的幾組之間以空行隔開；
 * 其餘的行是節點文字，緊鄰 `>` 行的空行不保留；`>` 後面沒有空格、行首 `\>` 的行留在節點文字。
 * 例：「需求分析」、空行、`> 訪談`、空行、`> 預算` → 節點文字「需求分析」，備註「訪談」、空行、「預算」
 */
export function splitNoteLines(content: Segment[]): { content: Segment[]; note: Segment[] } {
  const lines = splitLines(content)
  const kinds = lines.map((line) => (isNoteLine(line) ? 'note' : isBlankLine(line) ? 'blank' : 'body'))
  const dropped = new Set<number>()
  for (let i = 0; i < lines.length; i++) {
    if (kinds[i] !== 'blank') continue
    let end = i
    while (end + 1 < lines.length && kinds[end + 1] === 'blank') end++
    if (kinds[i - 1] === 'note' || kinds[end + 1] === 'note') for (let j = i; j <= end; j++) dropped.add(j)
    i = end
  }

  const body: Line[] = []
  const note: Line[] = []
  let inGroup = false
  lines.forEach((line, i) => {
    if (kinds[i] === 'note') {
      if (!inGroup && note.length > 0) note.push([])
      inGroup = true
      note.push(replaceStart(line, NOTE_MARKER.length, ''))
      return
    }
    inGroup = false
    if (!dropped.has(i)) body.push(line)
  })
  return { content: joinLines(body), note: joinLines(note) }
}

/** 進入編輯時把備註接在節點文字之後：中間空一行，每行（含空行）開頭加 `> ` */
export function mergeNoteLines(content: Segment[], note: Segment[] | undefined): Segment[] {
  if (!note || note.length === 0) return content
  const noteLines = splitLines(note).map((line) => (isBlankLine(line) ? [{ type: 'text' as const, text: NOTE_MARKER }] : replaceStart(line, 0, NOTE_MARKER)))
  const body = content.length > 0 ? [...splitLines(content), []] : []
  return joinLines([...body, ...noteLines])
}

/** 結束編輯：編輯區的內容拆成節點文字與備註一起保存；沒有備註時類型一併移除；沒有改變時回傳原畫布 */
export function updateContentWithNote(canvas: Canvas, nodeId: string, edited: Segment[], now: number = Date.now()): Canvas {
  const { content, note } = splitNoteLines(edited)
  const target: NoteTarget = { kind: 'node', id: nodeId }
  const next = setNote(updateContent(canvas, nodeId, content, now), target, note, now)
  return note.length === 0 ? setNoteType(next, target, undefined, now) : next
}

/** 在內容最後新增一行空白備註，caret 為記號之後的位置；和節點文字之間空一行，最後已經是空白備註時直接使用那一行 */
export function appendNoteLine(content: Segment[]): { content: Segment[]; caret: number } {
  const lines = splitLines(content)
  const last = lines[lines.length - 1]
  const marker: Line = [{ type: 'text', text: NOTE_MARKER }]
  const emptyNote = isNoteLine(last) && unitLength(last) === NOTE_MARKER.length
  const kept = isBlankLine(last) || emptyNote ? lines.slice(0, -1) : lines
  const beforeLast = kept.at(-1)
  const gap: Line[] = beforeLast && !isBlankLine(beforeLast) && !isNoteLine(beforeLast) ? [[]] : []
  const next = [...kept, ...gap, marker]
  return { content: joinLines(next), caret: next.reduce((sum, line) => sum + unitLength(line) + 1, 0) - 1 }
}

/** 內容中圖片的位置，依渲染結果的顯示順序（節點文字的圖片在前、`>` 行的圖片在後） */
export function imageOrder(content: Segment[]): number[] {
  const body: number[] = []
  const notes: number[] = []
  let lineStart = true
  let noteLine = false
  content.forEach((segment, index) => {
    if (segment.type === 'text') {
      segment.text.split('\n').forEach((part, i) => {
        if (i > 0) lineStart = true
        if (lineStart && part) {
          noteLine = isNoteText(part)
          lineStart = false
        }
      })
      return
    }
    if (lineStart) {
      noteLine = false
      lineStart = false
    }
    if (segment.type === 'image') (noteLine ? notes : body).push(index)
  })
  return [...body, ...notes]
}

/** 關聯線標籤（純文字，公式寫成 `$...$`）接上備註，作為編輯面板的內容 */
export function mergeLabelNote(label: string, note: Segment[] | undefined): Segment[] {
  return mergeNoteLines(textToFormula(textContent(label)), note)
}

/** 編輯面板的內容中，`>` 行以外的部分轉成純文字標籤（公式寫成 `$...$`，圖片略過） */
export function labelOf(edited: Segment[]): string {
  return textOnly(formulaToText(splitNoteLines(edited).content))
}

/** 編輯區的原文（公式已寫成 `$...$`）中的標籤 */
export function labelSource(source: Segment[]): string {
  return textOnly(splitNoteLines(source).content)
}

const textOnly = (content: Segment[]) => content.map((segment) => (segment.type === 'text' ? segment.text : '')).join('')

/** 結束關聯線標籤的編輯：標籤與備註一起保存；沒有備註時類型一併移除；沒有改變時回傳原畫布 */
export function updateRelationWithNote(canvas: Canvas, relationId: string, edited: Segment[], now: number = Date.now()): Canvas {
  const { note } = splitNoteLines(edited)
  const target: NoteTarget = { kind: 'relation', id: relationId }
  const next = setNote(updateRelation(canvas, relationId, { label: labelOf(edited) }, now), target, note, now)
  return note.length === 0 ? setNoteType(next, target, undefined, now) : next
}

type NoteFields = Pick<MindNode, 'noteType' | 'noteDisplay' | 'noteStyle'>
const NOTE_FIELDS = ['noteType', 'noteDisplay', 'noteStyle'] as const

const itemOf = (canvas: Canvas, { kind, id }: NoteTarget): MindNode | Relation | undefined =>
  kind === 'node' ? canvas.nodes[id] : relationsOf(canvas)[id]

function withFields(canvas: Canvas, target: NoteTarget, fields: NoteFields, now: number): Canvas {
  const item = itemOf(canvas, target)
  if (!item || NOTE_FIELDS.every((key) => item[key] === fields[key])) return canvas
  if (target.kind === 'relation') return updateRelation(canvas, target.id, { noteType: fields.noteType, noteDisplay: fields.noteDisplay, noteStyle: fields.noteStyle }, now)
  const node = { ...(item as MindNode), updatedAt: now }
  for (const key of NOTE_FIELDS) {
    if (fields[key] === undefined) delete node[key]
    else Object.assign(node, { [key]: fields[key] })
  }
  return { ...canvas, nodes: { ...canvas.nodes, [node.id]: node }, updatedAt: now }
}

/** 編輯中的內容：同結束編輯，但刪掉所有 `>` 行時先保留備註的類型、展開狀態與樣式，之後可能再輸入備註 */
export function updateDraftWithNote(canvas: Canvas, target: NoteTarget, edited: Segment[], now: number = Date.now()): Canvas {
  const item = itemOf(canvas, target)
  if (!item) return canvas
  const { content, note } = splitNoteLines(edited)
  const next =
    target.kind === 'node' ? updateContent(canvas, target.id, content, now) : updateRelation(canvas, target.id, { label: labelOf(edited) }, now)
  return withFields(setNote(next, target, note, now), target, item, now)
}

/** 沒有備註時移除備註的類型、展開狀態與樣式；沒有改變時回傳原畫布 */
export function clearEmptyNote(canvas: Canvas, target: NoteTarget, now: number = Date.now()): Canvas {
  return itemOf(canvas, target)?.note ? canvas : withFields(canvas, target, {}, now)
}

export type NoteConvertMode = 'below' | 'paragraph' | 'line'

/** 編輯器中的長度：文字每字 1、圖片 1（編輯器中公式已是 $...$ 文字） */
export const unitLength = (line: Line) => line.reduce((sum, segment) => sum + (segment.type === 'text' ? segment.text.length : 1), 0)

const toNoteLine = (line: Line): Line => (isNoteLine(line) ? line : [{ type: 'text', text: '> ' }, ...line])

/** 把 moved 移到最後；前面最後一行是一般文字時先空一行 */
function moveToEnd(rest: Line[], moved: Line[]): Line[] {
  const last = rest[rest.length - 1]
  const gap = last && !isBlankLine(last) && !isNoteLine(last) ? [[] as Line] : []
  return [...rest, ...gap, ...moved]
}

/**
 * 編輯器內容中把行轉為備註（first、last 為起點與選取最後一行的行號）：
 * - below：起點到最後一行，每行加「> 」
 * - paragraph：起點到段落結尾（空行或內容最後）每行加「> 」；這段已全部是備註時改為移到內容最後
 * - line：起點到 last 每行加「> 」，依序移到內容最後
 * 已是備註的行不重複加；沒有改變時回傳 null。caret 為起點那一行行尾的位置（編輯器單位）
 */
export function convertNoteLines(
  content: Segment[],
  first: number,
  last: number,
  mode: NoteConvertMode,
): { content: Segment[]; caret: number } | null {
  const lines = splitLines(content)
  let next: Line[]
  let target: number
  if (mode === 'below') {
    next = [...lines.slice(0, first), ...lines.slice(first).map(toNoteLine)]
    target = first
  } else if (mode === 'paragraph') {
    let end = first
    while (end + 1 < lines.length && !isBlankLine(lines[end + 1])) end += 1
    const block = lines.slice(first, end + 1)
    if (block.every(isNoteLine)) {
      if (end === lines.length - 1) return null
      next = moveToEnd([...lines.slice(0, first), ...lines.slice(end + 1)], block)
      target = next.length - block.length
    } else {
      next = [...lines.slice(0, first), ...block.map(toNoteLine), ...lines.slice(end + 1)]
      target = first
    }
  } else {
    const moved = lines.slice(first, last + 1).map(toNoteLine)
    if (last === lines.length - 1) next = [...lines.slice(0, first), ...moved]
    else next = moveToEnd([...lines.slice(0, first), ...lines.slice(last + 1)], moved)
    target = next.length - moved.length
  }
  const result = joinLines(next)
  if (JSON.stringify(result) === JSON.stringify(joinLines(lines))) return null
  const caret = next.slice(0, target + 1).reduce((sum, line) => sum + unitLength(line) + 1, 0) - 1
  return { content: result, caret }
}
