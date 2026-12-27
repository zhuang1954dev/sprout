import { describe, expect, it } from 'vitest'
import type { TagAlign, TagPlacement } from './model'
import type { TagGroupSize } from './tagLayout'
import { arrangeTags, BORDER_TAG_INSET, contentWrapWidth, TAG_GAP } from './tagLayout'

const CONTENT = { width: 100, height: 20 }
const CHROME = { x: 13, y: 7 }
const group = (placement: TagPlacement, width = 40, height = 18, align: TagAlign = 'start'): TagGroupSize => ({ placement, align, width, height })
const rectOf = (frame: ReturnType<typeof arrangeTags>, placement: TagPlacement) => frame.groups.find((g) => g.placement === placement)!.rect

describe('arrangeTags', () => {
  it('沒有標籤：節點為內容加內距與框線，沒有外距', () => {
    const frame = arrangeTags(CONTENT, CHROME, [])
    expect(frame.size).toEqual({ width: 126, height: 34 })
    expect(frame.content).toEqual({ x: 13, y: 7, width: 100, height: 20 })
    expect(frame.margin).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
  })

  it('節點內下方：高度加上膠囊列，靠左對齊內容區；寬度取較寬者', () => {
    const frame = arrangeTags(CONTENT, CHROME, [group('inside-bottom', 140)])
    expect(frame.size).toEqual({ width: 166, height: 34 + 18 + TAG_GAP })
    expect(rectOf(frame, 'inside-bottom')).toEqual({ x: 13, y: 7 + 20 + TAG_GAP, width: 140, height: 18 })
    expect(frame.content.x).toBe(13 + 20)
  })

  it('節點內上方、置中與靠右', () => {
    const center = arrangeTags(CONTENT, CHROME, [group('inside-top', 40, 18, 'center')])
    expect(rectOf(center, 'inside-top')).toEqual({ x: 13 + 30, y: 7, width: 40, height: 18 })
    expect(center.content.y).toBe(7 + 18 + TAG_GAP)
    const end = arrangeTags(CONTENT, CHROME, [group('inside-top', 40, 18, 'end')])
    expect(rectOf(end, 'inside-top').x).toBe(13 + 60)
  })

  it('節點內左右：寬度加上膠囊欄，內容在中間；直排靠上、置中、靠下', () => {
    const frame = arrangeTags(CONTENT, CHROME, [group('inside-left', 30, 40), group('inside-right', 20, 18, 'end')])
    expect(frame.size).toEqual({ width: 26 + 30 + TAG_GAP + 100 + TAG_GAP + 20, height: 14 + 40 })
    expect(rectOf(frame, 'inside-left')).toEqual({ x: 13, y: 7, width: 30, height: 40 })
    expect(frame.content).toEqual({ x: 13 + 30 + TAG_GAP, y: 7 + 10, width: 100, height: 20 })
    expect(rectOf(frame, 'inside-right')).toEqual({ x: frame.size.width - 13 - 20, y: 7 + 22, width: 20, height: 18 })
  })

  it('節點外：在框外 4px，不改變節點大小，外距為超出的距離', () => {
    const frame = arrangeTags(CONTENT, CHROME, [group('outside-top'), group('outside-right', 30, 18, 'center'), group('outside-bottom', 200, 18, 'center')])
    expect(frame.size).toEqual({ width: 126, height: 34 })
    expect(rectOf(frame, 'outside-top')).toEqual({ x: 0, y: -TAG_GAP - 18, width: 40, height: 18 })
    expect(rectOf(frame, 'outside-right')).toEqual({ x: 126 + TAG_GAP, y: 8, width: 30, height: 18 })
    expect(rectOf(frame, 'outside-bottom')).toEqual({ x: -37, y: 34 + TAG_GAP, width: 200, height: 18 })
    expect(frame.margin).toEqual({ top: 22, right: 37, bottom: 22, left: 37 })
  })

  it('節點外左邊：外距為膠囊寬度加間距', () => {
    expect(arrangeTags(CONTENT, CHROME, [group('outside-left', 50)]).margin).toEqual({ top: 0, right: 0, bottom: 0, left: 50 + TAG_GAP })
  })

  it('框線上：膠囊中線對齊上、下框線，靠左時離邊緣 8px；改字級（高度）後仍對齊', () => {
    const frame = arrangeTags(CONTENT, CHROME, [group('border-top', 40, 18), group('border-bottom', 40, 24, 'end')])
    const top = rectOf(frame, 'border-top')
    const bottom = rectOf(frame, 'border-bottom')
    expect(top).toEqual({ x: BORDER_TAG_INSET, y: -9, width: 40, height: 18 })
    expect(top.y + top.height / 2).toBe(0)
    expect(bottom.y + bottom.height / 2).toBe(frame.size.height)
    expect(bottom.x).toBe(126 - BORDER_TAG_INSET - 40)
    expect(frame.margin).toEqual({ top: 9, right: 0, bottom: 12, left: 0 })
    // 在節點內的一半加 4px 不放內容：上方 9 + 4 - 7，下方 12 + 4 - 7
    expect(frame.content.y).toBe(7 + 6)
    expect(frame.size.height).toBe(34 + 6 + 9)
  })

  it('固定寬度：節點寬度固定，內容換行寬度扣掉節點內左右的膠囊', () => {
    const groups = [group('inside-left', 30)]
    expect(contentWrapWidth(200, CHROME.x, groups)).toBe(200 - 26 - 30 - TAG_GAP)
    const frame = arrangeTags({ width: 200 - 26 - 30 - TAG_GAP, height: 40 }, CHROME, groups, 200)
    expect(frame.size.width).toBe(200)
  })

  it('備註框在節點內、內容與節點內下方膠囊的下方 4px；比內容寬時撐寬節點，節點寬高包含備註框', () => {
    const frame = arrangeTags(CONTENT, CHROME, [group('inside-bottom', 40)], undefined, { width: 160, height: 30 })
    expect(frame.size).toEqual({ width: 160 + 26, height: 14 + 20 + TAG_GAP + 18 + TAG_GAP + 30 })
    expect(frame.note).toEqual({ x: 13, y: 7 + 20 + TAG_GAP + 18 + TAG_GAP, width: 160, height: 30 })
    expect(frame.content.x).toBe(13 + 30)
    expect(frame.margin).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
  })

  it('備註框比內容窄時寬度撐滿節點內部（節點寬度扣掉內距與框線）', () => {
    const frame = arrangeTags(CONTENT, CHROME, [], undefined, { width: 40, height: 30 })
    expect(frame.size.width).toBe(126)
    expect(frame.note).toEqual({ x: 13, y: 7 + 20 + TAG_GAP, width: 100, height: 30 })
  })

  it('內容高度為 0（節點沒有文字）時不留內容的位置與間隔，節點內只有備註框', () => {
    const frame = arrangeTags({ width: 0, height: 0 }, CHROME, [], undefined, { width: 40, height: 30 })
    expect(frame.size).toEqual({ width: 40 + 26, height: 30 + 14 })
    expect(frame.note).toEqual({ x: 13, y: 7, width: 40, height: 30 })
  })

  it('內容高度為 0 時，節點內下方的膠囊與備註框仍間隔 4px', () => {
    const frame = arrangeTags({ width: 0, height: 0 }, CHROME, [group('inside-bottom', 40)], undefined, { width: 40, height: 30 })
    expect(rectOf(frame, 'inside-bottom').y).toBe(7)
    expect(frame.note!.y).toBe(7 + 18 + TAG_GAP)
    expect(frame.size.height).toBe(14 + 18 + TAG_GAP + 30)
  })

  it('沒有展開備註時沒有 note', () => {
    expect(arrangeTags(CONTENT, CHROME, []).note).toBeUndefined()
  })
})

describe('內容依節點的對齊設定排列', () => {
  const content = { width: 40, height: 20 }
  const chrome = { x: 10, y: 5 }
  const note = { width: 100, height: 30 }

  it('備註框比內容寬時，靠左、置中、靠右各自貼齊；沒有設定時置中', () => {
    expect(arrangeTags(content, chrome, [], undefined, note, 'left').content.x).toBe(10)
    expect(arrangeTags(content, chrome, [], undefined, note, 'center').content.x).toBe(40)
    expect(arrangeTags(content, chrome, [], undefined, note, 'right').content.x).toBe(70)
    expect(arrangeTags(content, chrome, [], undefined, note).content.x).toBe(40)
  })

  it('節點內左邊有膠囊時，靠左的內容接在膠囊後面', () => {
    const tag = { placement: 'inside-left', align: 'center', width: 20, height: 10 } as const
    expect(arrangeTags(content, chrome, [tag], undefined, note, 'left').content.x).toBe(10 + 20 + TAG_GAP)
  })
})
