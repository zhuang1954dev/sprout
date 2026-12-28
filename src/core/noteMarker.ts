/** 編輯器中備註行開頭的記號；`>` 後面沒有空格時是一般文字 */
export const NOTE_MARKER = '> '

export const isNoteText = (line: string): boolean => line.startsWith(NOTE_MARKER)
