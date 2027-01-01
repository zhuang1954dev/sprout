import { formatVersion } from '../../core/version'

const VERSION = formatVersion(__COMMIT__, new Date(__BUILD_TIME__))

/** 齒輪選單最下方：分隔線與版本資訊（不是選項，不可點選） */
export function VersionInfo() {
  return (
    <>
      <div className="mx-1 my-1.5 h-px bg-line" />
      <p className="my-1.5 text-center text-13 text-subtle select-text">{VERSION}</p>
    </>
  )
}
