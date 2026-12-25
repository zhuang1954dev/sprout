const pad = (n: number) => String(n).padStart(2, '0')

/** 版本顯示文字：「<commit 短 hash> · <建置時間>」，時間以這台裝置的時區顯示到分鐘 */
export function formatVersion(commit: string, builtAt: Date): string {
  const date = `${builtAt.getFullYear()}-${pad(builtAt.getMonth() + 1)}-${pad(builtAt.getDate())}`
  const time = `${pad(builtAt.getHours())}:${pad(builtAt.getMinutes())}`
  return `${commit} · ${date} ${time}`
}
