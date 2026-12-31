import { describe, expect, it } from 'vitest'
import { formatFileDate } from './fileDate'

const at = (year: number, month: number, day: number, hour = 12) => new Date(year, month - 1, day, hour).getTime()
/** 2026-12-24 為週四 */
const now = at(2026, 12, 24, 9)

describe('formatFileDate', () => {
  it('依日曆日顯示今天、昨天', () => {
    expect(formatFileDate(at(2026, 12, 24, 0), now)).toBe('今天')
    expect(formatFileDate(at(2026, 12, 23, 23), now)).toBe('昨天')
    expect(formatFileDate(at(2026, 12, 23, 0), now)).toBe('昨天')
  })

  it('一週內顯示星期', () => {
    expect(formatFileDate(at(2026, 12, 22), now)).toBe('週二')
    expect(formatFileDate(at(2026, 12, 18), now)).toBe('週五')
  })

  it('更早或比現在晚的日期顯示月/日，不同年加上年', () => {
    expect(formatFileDate(at(2026, 12, 17), now)).toBe('12/17')
    expect(formatFileDate(at(2026, 12, 25), now)).toBe('12/25')
    expect(formatFileDate(at(2025, 12, 3), now)).toBe('2025/12/3')
  })
})
