import { describe, expect, it } from 'vitest'
import { applyTextEdits, autoNumberNewLine } from './autoNumber'

/** 以 | 標示游標（或以兩個 | 標示選取範圍），回傳換行後的文字與游標；不適用時回傳 null */
function press(marked: string): string | null {
  const start = marked.indexOf('|')
  const second = marked.indexOf('|', start + 1)
  const end = second === -1 ? start : second - 1
  const text = marked.replaceAll('|', '')
  const result = autoNumberNewLine(text, start, end)
  if (!result) return null
  const after = applyTextEdits(text, result.edits)
  return after.slice(0, result.caret) + '|' + after.slice(result.caret)
}

describe('autoNumberNewLine', () => {
  it('行尾換行，下一行補上下一個編號', () => {
    expect(press('1. 蘋果|')).toBe('1. 蘋果\n2. |')
  })

  it('多位數的編號接續', () => {
    expect(press('9. 蘋果|')).toBe('9. 蘋果\n10. |')
  })

  it('游標在行中間：後面的文字移到新的一行並加上編號', () => {
    expect(press('1. 蘋|果')).toBe('1. 蘋\n2. |果')
  })

  it('有選取範圍時，取代選取的文字', () => {
    expect(press('1. 蘋|果汁|')).toBe('1. 蘋\n2. |')
  })

  it('緊接在後的連續編號行依序重排', () => {
    expect(press('1. 蘋果|\n2. 香蕉\n3. 芭樂')).toBe('1. 蘋果\n2. |\n3. 香蕉\n4. 芭樂')
  })

  it('重排到第一個不是編號的行為止', () => {
    expect(press('1. 蘋果|\n2. 香蕉\n說明\n3. 芭樂')).toBe('1. 蘋果\n2. |\n3. 香蕉\n說明\n3. 芭樂')
  })

  it('有縮排的行不算在連續編號行內', () => {
    expect(press('1. 蘋果|\n  2. 子項\n2. 香蕉')).toBe('1. 蘋果\n2. |\n  2. 子項\n2. 香蕉')
  })

  it('前面的行不受影響', () => {
    expect(press('5. 前面\n1. 蘋果|')).toBe('5. 前面\n1. 蘋果\n2. |')
  })

  it('只有編號的行換行：移除編號，游標留在這一行', () => {
    expect(press('1. 蘋果\n2. |')).toBe('1. 蘋果\n|')
    expect(press('1. 蘋果\n2. |\n說明')).toBe('1. 蘋果\n|\n說明')
  })

  it('有縮排的行不處理', () => {
    expect(press('  1. 子項|')).toBeNull()
  })

  it('其他格式不處理', () => {
    expect(press('- 蘋果|')).toBeNull()
    expect(press('1) 蘋果|')).toBeNull()
    expect(press('1.蘋果|')).toBeNull()
    expect(press('蘋果|')).toBeNull()
  })

  it('游標在編號之前不處理', () => {
    expect(press('|1. 蘋果')).toBeNull()
    expect(press('1.| 蘋果')).toBeNull()
  })

  it('選取範圍跨行不處理', () => {
    expect(press('1. 蘋|果\n2. 香|蕉')).toBeNull()
  })

  it('只看游標所在的行', () => {
    expect(press('1. 蘋果\n香蕉|')).toBeNull()
  })
})
