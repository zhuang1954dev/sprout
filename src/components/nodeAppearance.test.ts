import { describe, expect, it, vi } from 'vitest'

vi.mock('katex/dist/katex.min.css', () => ({}))

const { noteBoxClass } = await import('./nodeAppearance')

describe('noteBoxClass', () => {
  it('畫布上的備註框只在換行處換行', () => {
    expect(noteBoxClass({}).split(' ')).toContain('whitespace-pre')
  })

  it('wrap 時（編輯面板）文字超過框寬自動換行', () => {
    const classes = noteBoxClass({}, true).split(' ')
    expect(classes).toContain('whitespace-pre-wrap')
    expect(classes).not.toContain('whitespace-pre')
  })
})
