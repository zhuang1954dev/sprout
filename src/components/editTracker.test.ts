import { describe, expect, it } from 'vitest'
import { plainText, textContent } from '../core/content'
import { createEditTracker, editKindOf } from './editTracker'

/** 模擬編輯區：set 為瀏覽器改變內容並發出 input */
function area(initial = '') {
  let text = initial
  let selection: [number, number] = [initial.length, initial.length]
  const edits: string[] = []
  const drafts: string[] = []
  const tracker = createEditTracker(
    () => ({ content: textContent(text), selection }),
    ({ kind, before, after }) =>
      edits.push(`${kind}:${plainText(before.content)}@${before.selection[0]}→${plainText(after.content)}@${after.selection[0]}`),
    (content) => drafts.push(plainText(content)),
  )
  tracker.reset()
  const select = (start: number, end: number) => {
    selection = [start, end]
  }
  const put = (next: string, caret = next.length) => {
    text = next
    selection = [caret, caret]
    tracker.input()
  }
  return { tracker, edits, drafts, put, select }
}

describe('createEditTracker', () => {
  it('記錄輸入前後的內容與游標', () => {
    const { tracker, edits, put } = area('A')
    tracker.beforeInput('insertText')
    put('AB')
    tracker.beforeInput('deleteContentBackward')
    put('A')
    expect(edits).toEqual(['insert:A@1→AB@2', 'delete:AB@2→A@1'])
  })

  it('選字中只更新內容，選字結束才算一次輸入', () => {
    const { tracker, edits, drafts, put } = area()
    tracker.compositionStart()
    for (const text of ['ㄒ', 'ㄒㄩ', '需']) {
      tracker.beforeInput('insertCompositionText')
      put(text)
    }
    expect(edits).toEqual([])
    expect(drafts).toEqual(['ㄒ', 'ㄒㄩ', '需'])
    tracker.settle()
    expect(edits).toEqual(['insert:@0→需@1'])
  })

  it('以選字取代選取的文字時算打字，字數變少也一樣', () => {
    const { tracker, edits, put, select } = area('中心主題')
    select(0, 4)
    tracker.compositionStart()
    put('需')
    tracker.settle()
    expect(edits).toEqual(['insert:中心主題@0→需@1'])
  })

  it('取消選字時不算輸入；選字中刪掉原有的字算刪除', () => {
    const { tracker, edits, put } = area('ab')
    tracker.compositionStart()
    put('abㄒ')
    put('ab')
    tracker.settle()
    expect(edits).toEqual([])
    tracker.compositionStart()
    put('a')
    tracker.settle()
    expect(edits).toEqual(['delete:ab@2→a@1'])
  })

  it('一個操作中的多次改動算一次；沒有改動時不算', () => {
    const { tracker, edits, put } = area('foo')
    tracker.operate('other', () => {
      tracker.beforeInput('insertText')
      put(' foo')
      put('  foo')
    })
    tracker.operate('other', () => undefined)
    expect(edits).toEqual(['other:foo@3→  foo@5'])
  })

  it('輸入事件的種類', () => {
    expect(['insertText', 'insertLineBreak', 'insertParagraph', 'deleteWordBackward', 'deleteByCut', 'insertFromPaste'].map(editKindOf)).toEqual([
      'insert',
      'newline',
      'newline',
      'delete',
      'other',
      'other',
    ])
  })
})
