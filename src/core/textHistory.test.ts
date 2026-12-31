import { describe, expect, it } from 'vitest'
import type { EditKind } from './editStep'
import { EMPTY_TEXT_HISTORY, moveText, recordText } from './textHistory'

const at = (text: string, caret = text.length) => ({ content: [{ type: 'text' as const, text }], selection: [caret, caret] as [number, number] })
const edit = (kind: EditKind, before: string, after: string) => ({ kind, before: at(before), after: at(after) })

describe('textHistory', () => {
  it('連續打字合成一步，換行後開始新的一步', () => {
    let history = recordText(EMPTY_TEXT_HISTORY, edit('insert', '', '甲'))
    history = recordText(history, edit('insert', '甲', '甲乙'))
    history = recordText(history, edit('newline', '甲乙', '甲乙\n'))
    expect(history.past).toHaveLength(2)
    const first = moveText(history, 'undo')!
    expect(first.state).toEqual(at('甲乙'))
    const second = moveText(first.history, 'undo')!
    expect(second.state).toEqual(at(''))
    expect(moveText(second.history, 'undo')).toBeNull()
  })

  it('重做回到修改後的內容；退回後再輸入時不能重做', () => {
    const history = recordText(EMPTY_TEXT_HISTORY, edit('other', '甲', '乙'))
    const undone = moveText(history, 'undo')!.history
    expect(moveText(undone, 'redo')!.state).toEqual(at('乙'))
    expect(moveText(recordText(undone, edit('insert', '甲', '甲丙')), 'redo')).toBeNull()
  })
})
