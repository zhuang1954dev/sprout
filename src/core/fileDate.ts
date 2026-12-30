const WEEKDAYS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六']

/** 從 a 到 b 相差幾個日曆日（依當地時間） */
function daysBetween(a: Date, b: Date): number {
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return (day(b) - day(a)) / (24 * 60 * 60 * 1000)
}

/** 檔案清單的日期：今天、昨天、一週內為星期、同一年為「月/日」，其他年份加上年 */
export function formatFileDate(time: number, now: number): string {
  const date = new Date(time)
  const today = new Date(now)
  const days = daysBetween(date, today)
  if (days === 0) return '今天'
  if (days === 1) return '昨天'
  if (days > 1 && days < 7) return WEEKDAYS[date.getDay()]
  const monthDay = `${date.getMonth() + 1}/${date.getDate()}`
  return date.getFullYear() === today.getFullYear() ? monthDay : `${date.getFullYear()}/${monthDay}`
}
