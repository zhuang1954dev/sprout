import { describe, expect, it } from 'vitest'
import type { Segment } from './model'
import { addChild, createFile } from './operations'
import { setNoteType } from './note'
import { plainText } from './content'
import { appendNoteLine, convertNoteLines, hasNoteLines, imageOrder, labelOf, labelSource, mergeLabelNote, mergeNoteLines, splitNoteLines, updateContentWithNote, updateRelationWithNote } from './noteLines'
import { addRelation, relationsOf } from './relations'

const text = (value: string): Segment[] => [{ type: 'text', text: value }]

describe('splitNoteLines', () => {
  it('> 行拆成備註，緊鄰的空行不保留，不相連的幾組以空行隔開', () => {
    expect(splitNoteLines(text('需求分析\n\n> 訪談\n> 記錄痛點\n\n> 預算'))).toEqual({
      content: text('需求分析'),
      note: text('訪談\n記錄痛點\n\n預算'),
    })
  })

  it('> 行寫在任何位置都集中到備註；中間的節點文字保留', () => {
    expect(splitNoteLines(text('> 開頭\n甲\n> 中間\n乙'))).toEqual({ content: text('甲\n乙'), note: text('開頭\n\n中間') })
  })

  it('只去掉第一個「> 」；> 後面沒有空格的行是節點文字', () => {
    expect(splitNoteLines(text('甲\n>乙\n>\n>> 丙\n> > 上限'))).toEqual({ content: text('甲\n>乙\n>\n>> 丙'), note: text('> 上限') })
  })

  it('行首 \\> 留在節點文字，不成為備註', () => {
    expect(splitNoteLines(text('\\> 3'))).toEqual({ content: text('\\> 3'), note: [] })
  })

  it('沒有 > 行時備註為空，節點文字的空行保留', () => {
    expect(splitNoteLines(text('甲\n\n乙'))).toEqual({ content: text('甲\n\n乙'), note: [] })
  })

  it('公式與圖片留在所在的行', () => {
    const content: Segment[] = [{ type: 'text', text: '甲\n> 見 ' }, { type: 'formula', latex: 'x' }]
    expect(splitNoteLines(content)).toEqual({ content: text('甲'), note: [{ type: 'text', text: '見 ' }, { type: 'formula', latex: 'x' }] })
  })
})

describe('mergeNoteLines', () => {
  it('備註接在節點文字之後，中間空一行，空行寫成「> 」', () => {
    expect(mergeNoteLines(text('需求分析'), text('訪談\n\n預算'))).toEqual(text('需求分析\n\n> 訪談\n> \n> 預算'))
  })

  it('沒有備註時原樣回傳；節點文字是空的時只有備註行', () => {
    const content = text('甲')
    expect(mergeNoteLines(content, undefined)).toBe(content)
    expect(mergeNoteLines([], text('訪談'))).toEqual(text('> 訪談'))
  })

  it('行首是公式的備註行也加上 > ', () => {
    expect(mergeNoteLines(text('甲'), [{ type: 'formula', latex: 'x' }])).toEqual([{ type: 'text', text: '甲\n\n> ' }, { type: 'formula', latex: 'x' }])
  })

  it('合併後再拆開回到原本的節點文字與備註', () => {
    const merged = mergeNoteLines(text('需求分析'), text('訪談\n記錄\n\n預算'))
    expect(splitNoteLines(merged)).toEqual({ content: text('需求分析'), note: text('訪談\n記錄\n\n預算') })
  })
})

describe('hasNoteLines', () => {
  it('有以 > 開頭的行時為 true', () => {
    expect(hasNoteLines(text('甲\n> 乙'))).toBe(true)
    expect(hasNoteLines(text('甲 > 乙\n\\> 丙\n>丁'))).toBe(false)
  })
})

describe('updateContentWithNote', () => {
  function setup() {
    const base = createFile('主題').canvases[0]
    const r = addChild(base, base.rootId)
    return { canvas: r.canvas, nodeId: r.nodeId! }
  }

  it('節點文字與備註一起保存', () => {
    const { canvas, nodeId } = setup()
    const next = updateContentWithNote(canvas, nodeId, text('需求分析\n\n> 訪談'), 500)
    expect(next.nodes[nodeId]).toMatchObject({ content: text('需求分析'), note: text('訪談'), updatedAt: 500 })
  })

  it('都沒有改變時回傳原畫布', () => {
    const { canvas, nodeId } = setup()
    const saved = updateContentWithNote(canvas, nodeId, text('甲\n\n> 乙'))
    expect(updateContentWithNote(saved, nodeId, text('甲\n> 乙'))).toBe(saved)
  })

  it('刪掉所有 > 行時移除備註與類型', () => {
    const { canvas, nodeId } = setup()
    const target = { kind: 'node', id: nodeId } as const
    const typed = setNoteType(updateContentWithNote(canvas, nodeId, text('甲\n> 乙')), target, 'todo')
    const next = updateContentWithNote(typed, nodeId, text('甲'))
    expect(next.nodes[nodeId].note).toBeUndefined()
    expect(next.nodes[nodeId].noteType).toBeUndefined()
  })

  it('還沒有備註時選的類型，結束時沒有 > 行也一併移除', () => {
    const { canvas, nodeId } = setup()
    const typed = setNoteType(canvas, { kind: 'node', id: nodeId }, 'todo')
    expect(updateContentWithNote(typed, nodeId, text('甲')).nodes[nodeId].noteType).toBeUndefined()
  })
})

describe('imageOrder', () => {
  it('節點文字的圖片在前，> 行的圖片在後', () => {
    const image = (assetId: string): Segment => ({ type: 'image', assetId, width: 40, height: 40 })
    const content: Segment[] = [{ type: 'text', text: '> 見' }, image('a'), { type: 'text', text: '\n甲' }, image('b')]
    expect(imageOrder(content)).toEqual([3, 1])
  })
})

describe('關聯線標籤與備註', () => {
  function setup() {
    const base = createFile('主題').canvases[0]
    const r = addChild(base, base.rootId)
    const link = addRelation(r.canvas, base.rootId, r.nodeId!)
    return { canvas: link.canvas, relationId: link.relationId! }
  }

  it('標籤接上備註；沒有標籤時只有備註行', () => {
    expect(mergeLabelNote('依據', text('出處'))).toEqual(text('依據\n\n> 出處'))
    expect(mergeLabelNote('', text('出處'))).toEqual(text('> 出處'))
  })

  it('> 行以外轉成純文字標籤，公式寫成 $...$', () => {
    expect(labelOf([{ type: 'text', text: '依據 ' }, { type: 'formula', latex: 'x' }, { type: 'text', text: '\n> 出處' }])).toBe('依據 $x$')
  })

  it('標籤的 $...$ 轉成公式，再轉回標籤時不會多出反斜線（#645）', () => {
    expect(mergeLabelNote('依據價$x$', text('出處'))).toEqual([
      { type: 'text', text: '依據價' },
      { type: 'formula', latex: 'x' },
      { type: 'text', text: '\n\n> 出處' },
    ])
    for (const label of ['依據價$x$', '價格 $5', '\\$x\\$', '$$a^2$$']) expect(labelOf(mergeLabelNote(label, undefined))).toBe(label)
  })

  it('編輯區原文中的標籤照原樣取出', () => {
    expect(labelSource(text('價$x$ \\$5\n\n> 出處'))).toBe('價$x$ \\$5')
  })

  it('標籤與備註一起保存；沒有改變時回傳原畫布；刪掉 > 行時移除備註', () => {
    const { canvas, relationId } = setup()
    const saved = updateRelationWithNote(canvas, relationId, text('依據\n\n> 出處'), 500)
    expect(relationsOf(saved)[relationId]).toMatchObject({ label: '依據', note: text('出處'), updatedAt: 500 })
    expect(updateRelationWithNote(saved, relationId, text('依據\n> 出處'))).toBe(saved)
    expect(relationsOf(updateRelationWithNote(saved, relationId, text('依據')))[relationId].note).toBeUndefined()
  })
})

describe('appendNoteLine', () => {
  const append = (value: string) => {
    const { content, caret } = appendNoteLine(value ? text(value) : [])
    return [plainText(content), caret]
  }

  it('加在內容最後，和節點文字之間空一行，游標在記號之後', () => {
    expect(append('訪談')).toEqual(['訪談\n\n> ', 6])
  })

  it('最後已有空行時不再多空一行', () => {
    expect(append('訪談\n')).toEqual(['訪談\n\n> ', 6])
    expect(append('訪談\n\n')).toEqual(['訪談\n\n> ', 6])
  })

  it('已有備註時接在備註之後', () => {
    expect(append('訪談\n\n> 週五前')).toEqual(['訪談\n\n> 週五前\n> ', 12])
    expect(append('> 週五前\n')).toEqual(['> 週五前\n> ', 8])
  })

  it('最後已經是空白備註時不再新增', () => {
    expect(append('> 週五前\n> ')).toEqual(['> 週五前\n> ', 8])
  })

  it('沒有內容時只有一行備註', () => {
    expect(append('')).toEqual(['> ', 2])
  })
})

describe('convertNoteLines', () => {
  const run = (value: string, first: number, last: number, mode: 'below' | 'paragraph' | 'line') => {
    const result = convertNoteLines(text(value), first, last, mode)
    return result && { text: plainText(result.content), caret: result.caret }
  }
  const sample = '需求分析\n訪談\n記錄痛點\n\n下一步'

  it('以下轉為備註：起點到最後一行都加上「> 」', () => {
    expect(run(sample, 1, 1, 'below')).toEqual({ text: '需求分析\n> 訪談\n> 記錄痛點\n> \n> 下一步', caret: 9 })
  })

  it('段落轉為備註：起點到段落結尾原地加上「> 」', () => {
    expect(run(sample, 1, 1, 'paragraph')).toEqual({ text: '需求分析\n> 訪談\n> 記錄痛點\n\n下一步', caret: 9 })
  })

  it('段落轉為備註：這段已全部是備註時移到最後，前面空一行', () => {
    expect(run('需求分析\n> 訪談\n> 記錄痛點\n\n下一步', 1, 1, 'paragraph')).toEqual({
      text: '需求分析\n\n下一步\n\n> 訪談\n> 記錄痛點',
      caret: 15,
    })
  })

  it('段落轉為備註：已在最後的備註段落沒有作用', () => {
    expect(run('需求分析\n\n> 訪談', 2, 2, 'paragraph')).toBeNull()
  })

  it('該行轉為備註：起點那一行加上「> 」移到最後', () => {
    expect(run(sample, 1, 1, 'line')).toEqual({ text: '需求分析\n記錄痛點\n\n下一步\n\n> 訪談', caret: 20 })
  })

  it('該行轉為備註：選取涵蓋的行依序移到最後，接在既有的備註之後', () => {
    expect(run('a\nb\nc\n\n> 備註', 0, 1, 'line')).toEqual({ text: 'c\n\n> 備註\n> a\n> b', caret: 11 })
  })

  it('該行轉為備註：最後一行原地加上「> 」', () => {
    expect(run('需求\n訪談', 1, 1, 'line')).toEqual({ text: '需求\n> 訪談', caret: 7 })
  })

  it('已是備註的行不重複加；沒有改變時回傳 null', () => {
    expect(run('需求\n> 訪談', 1, 1, 'below')).toBeNull()
    expect(run('需求\n> 訪談', 1, 1, 'line')).toBeNull()
  })

  it('圖片算一個位置', () => {
    const result = convertNoteLines(
      [{ type: 'text', text: 'a\n' }, { type: 'image', assetId: 'x', width: 10, height: 10 }, { type: 'text', text: 'b' }],
      1,
      1,
      'below',
    )
    expect(result?.caret).toBe(6)
  })
})
