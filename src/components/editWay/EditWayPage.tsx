import type { EditWay } from '../../core/editWay'
import { isMobile } from '../mobile'
import { FullPage } from '../page/FullPage'
import { EditWayCards } from './EditWayCards'
import { PhoneStage, WayStage } from './EditWaySample'

interface Props {
  way: EditWay
  onChange: (way: Partial<EditWay>) => void
  onBack: () => void
}

/** 設定的「編輯方式」：電腦左邊大範例、右邊卡片，手機範例在上、卡片在下；點一張就選好，範例跟著改變 */
export function EditWayPage({ way, onChange, onBack }: Props) {
  const cards = <EditWayCards way={way} onChange={onChange} editing={false} beside />
  return (
    <FullPage title="編輯方式" onBack={onBack}>
      {isMobile() ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <PhoneStage mode={way.mode} />
          <div className="flex-none border-t border-t-line bg-white p-3 pb-[calc(--spacing(3)+env(safe-area-inset-bottom))]">{cards}</div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-8 py-7">
          <div className="flex items-start gap-6">
            <WayStage {...way} />
            <div className="w-93.5 flex-none">{cards}</div>
          </div>
        </div>
      )}
    </FullPage>
  )
}
