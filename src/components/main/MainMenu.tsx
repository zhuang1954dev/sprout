import { useRef, useState } from 'react'
import { ActionButton } from '../page/ActionButton'
import { PopoverItem } from '../page/PopoverItem'
import { VersionInfo } from '../page/VersionInfo'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { DropMenu } from './DropMenu'

export interface AccountAction {
  label: string
  run: () => void
}

export interface MainMenuActions {
  /** 帳號顯示的名稱；免登入時為 null，直接列出「使用 Google 登入」 */
  account: string | null
  accountActions: AccountAction[]
  onCreateFile: () => void
  onImport: () => void
  onOpenAllFiles: () => void
  onOpenSettings: () => void
}

/** 左上角的齒輪：檔案、設定與帳號 */
export function MainMenu({ account, accountActions, onCreateFile, onImport, onOpenAllFiles, onOpenSettings }: MainMenuActions) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const keys = useShortcutKeys()
  const close = () => {
    setOpen(false)
    setAccountOpen(false)
  }
  /** 先關閉選單再執行 */
  const then = (run: () => void) => () => {
    close()
    run()
  }

  return (
    <>
      <ActionButton ref={button} icon="gear" label="選單" title="檔案、設定與帳號" layout="iconNarrow" active={open} expanded={open} onClick={() => setOpen(true)} />
      {open && (
        <DropMenu label="選單" anchor={button} onClose={close} className="w-55">
          <div className="overflow-y-auto p-1.5">
            <PopoverItem icon="plus" label="新增檔案" title={withKey('新增檔案', keys, 'newFile')} onClick={then(onCreateFile)} />
            <PopoverItem icon="importFile" label="匯入檔案" title={withKey('匯入檔案', keys, 'importFile')} onClick={then(onImport)} />
            <PopoverItem icon="folder" label="所有檔案" title={withKey('所有檔案', keys, 'allFiles')} submenu onClick={then(onOpenAllFiles)} />
            <div className="mx-1 my-1.5 h-px bg-line" />
            <PopoverItem icon="sliders" label="設定" title={withKey('設定', keys, 'openSettings')} onClick={then(onOpenSettings)} />
            {account === null ? (
              accountActions.map(({ label, run }) => <PopoverItem key={label} icon="person" label={label} onClick={then(run)} />)
            ) : (
              <PopoverItem
                leading={
                  <span className="-mx-0.5 flex size-5.5 flex-none items-center justify-center rounded-full bg-accent text-11 text-white">
                    {account.slice(0, 1).toUpperCase()}
                  </span>
                }
                label={account}
                submenu
                expanded={accountOpen}
                active={accountOpen}
                onClick={() => setAccountOpen(!accountOpen)}
              />
            )}
            <VersionInfo />
          </div>
          {accountOpen && (
            <div
              role="group"
              aria-label="帳號"
              className="absolute bottom-8.75 left-[calc(100%+--spacing(1.5))] box-border w-38 rounded-xl border border-line bg-white p-1.5 shadow-panel mobile:top-[calc(100%+--spacing(1.5))] mobile:right-0 mobile:bottom-auto mobile:left-auto"
            >
              {accountActions.map(({ label, run }) => (
                <PopoverItem key={label} label={label} onClick={then(run)} />
              ))}
            </div>
          )}
        </DropMenu>
      )}
    </>
  )
}
