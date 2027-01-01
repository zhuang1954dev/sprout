import type { ReactNode } from 'react'
import type { EditWay, PanelMode, PanelPosition } from '../../core/editWay'
import { isBeside } from '../../core/editWay'
import { PANEL_BUTTON } from '../edit/PanelButton'
import { splitClass } from '../edit/panelSplit'
import { Icon } from '../Icon'
import type { IconName } from '../Icon'
import { useElementSize } from '../useElementSize'

/** 範例都是縮小的編輯面板與心智圖，座標與大小為縮小前的像素 */
interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** 以原本的大小畫好再縮小，文字與按鈕的比例和真正的面板相同 */
function Scaled({ width, height, scale, children }: { width: number; height: number; scale: number; children: ReactNode }) {
  return (
    <span aria-hidden="true" className="absolute top-0 left-0 block origin-top-left text-14 font-normal text-ink" style={{ width, height, transform: `scale(${scale})` }}>
      {children}
    </span>
  )
}

function Button({ icon, label, on, arrow, off }: { icon: IconName; label?: string; on?: boolean; arrow?: boolean; off?: boolean }) {
  return (
    <span className={`${PANEL_BUTTON} ${on ? 'bg-accent-soft text-accent-strong' : off ? 'text-faint' : ''}`}>
      <Icon name={icon} size={16} />
      {label && (
        <span className="flex items-center gap-0.5">
          {label}
          {arrow && <Icon name="chevronDown" size={12} />}
        </span>
      )}
    </span>
  )
}

const INSERTS = (
  <>
    <Button icon="link" label="網址" />
    <Button icon="map" label="連結節點" />
    <Button icon="formula" label="公式" />
    <Button icon="image" label="圖片" />
    <Button icon="codeBlock" label="程式碼區塊" />
    <Button icon="note" label="備註" />
  </>
)

const SOURCE = (
  <>
    **重點**：單手
    <br />
    五位使用者
  </>
)

const RESULT = (
  <>
    <b>重點</b>：單手
    <br />
    五位使用者
  </>
)

/** 面板的內容：打字區與結果 */
function Body({ mode }: { mode: PanelMode }) {
  const split = splitClass(mode)
  return (
    <span className={`flex min-h-0 flex-1 ${split.area}`}>
      {mode !== 'render' && (
        <span className="block min-w-0 flex-1 px-4 py-3 leading-6 mobile:text-16">
          {SOURCE}
          <span className="ml-px inline-block h-4.5 w-0.5 bg-accent align-middle" />
        </span>
      )}
      {mode !== 'source' && (
        <span className={`block min-w-0 flex-1 px-4 py-3 leading-6 mobile:text-16 ${split.result}`}>
          {RESULT}
        </span>
      )}
    </span>
  )
}

/** 一列放得下功能列的面板寬度 */
const ONE_ROW = 600

/** 電腦的編輯面板 */
function PanelSample({ box, mode, position }: { box: Box } & EditWay) {
  return (
    <span
      className="absolute box-border flex flex-col overflow-hidden rounded-xl border-2 border-accent bg-white shadow-panel"
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
    >
      <span className="flex h-12.5 flex-none items-center border-b border-b-line pr-2 pl-4">
        <span className="flex-1 text-15">訪談</span>
        <Button icon="functionBar" label="功能列" on />
        <Button icon="editWay" label="編輯方式" arrow />
        <Button icon="maximize" label="放大" off={isBeside(position)} />
        <Button icon="close" />
      </span>
      <span className={`flex flex-none flex-wrap content-start items-center gap-y-1 border-b border-b-line p-1 ${box.width < ONE_ROW ? 'h-19' : 'h-11.5'}`}>{INSERTS}</span>
      <Body mode={mode} />
    </span>
  )
}

const KEY_ROWS = ['ㄅㄉㄓㄚㄞㄢㄦ', 'ㄆㄊㄍㄐㄔㄗㄧㄛㄟㄣ', 'ㄇㄋㄎㄑㄕㄘㄨㄜㄠㄤ', 'ㄈㄌㄏㄒㄖㄙㄩ']
const key = 'flex h-11 items-center justify-center rounded-md text-16'

function Keyboard() {
  return (
    <span className="flex h-72.5 flex-none flex-col gap-2.25 bg-line px-1 py-2">
      {KEY_ROWS.map((row, index) => (
        <span key={row} className="flex justify-center gap-1.25">
          {index === 3 && <span className={`${key} w-11 bg-faint text-13`}>123</span>}
          {[...row].map((letter) => (
            <span key={letter} className={`${key} w-8 bg-white`}>
              {letter}
            </span>
          ))}
          {index === 3 && <span className={`${key} w-11 bg-faint text-13`}>⌫</span>}
        </span>
      ))}
      <span className="flex gap-1.25">
        <span className={`${key} flex-1 bg-white text-14`}>空格</span>
        <span className={`${key} w-22 bg-faint text-13`}>換行</span>
      </span>
    </span>
  )
}

const PHONE = { width: 372, height: 664 }

/** 手機的編輯面板：全螢幕，功能列貼著鍵盤；只有結果時沒有鍵盤 */
function PhoneSample({ mode }: { mode: PanelMode }) {
  return (
    <span className="flex h-full flex-col overflow-hidden bg-white">
      <span className="flex h-14 flex-none items-center border-b border-b-line pr-1.5 pl-3">
        <span className="flex-1 text-15">訪談</span>
        <Button icon="undo" label="上一步" />
        <Button icon="redo" label="下一步" />
        <Button icon="editWay" label="編輯方式" arrow />
        <Button icon="functionBar" label="功能列" on />
        <span className="ml-1 flex h-9 items-center rounded-lg bg-accent px-2.75 text-14 text-white">完成</span>
      </span>
      <Body mode={mode} />
      <span className="flex h-14 flex-none items-center overflow-hidden border-t border-t-line p-1">
        {INSERTS}
        <span className="mx-1 h-5 w-px flex-none bg-line" />
        <Button icon="indent" label="增加縮排" />
      </span>
      {mode !== 'render' && <Keyboard />}
    </span>
  )
}

const curve = (x: number, y: number, toX: number, toY: number) => {
  const middle = (x + toX) / 2
  return `M${x} ${y}C${middle} ${y} ${middle} ${toY} ${toX} ${toY}`
}

function Lines({ paths }: { paths: string[] }) {
  return (
    <svg className="absolute inset-0 size-full overflow-visible fill-none stroke-faint stroke-2">
      <path d={paths.join('')} />
    </svg>
  )
}

/** x、y 為節點的中心 */
function Node({ x, y, root, children }: { x: number; y: number; root?: boolean; children: ReactNode }) {
  return (
    <span
      className={`absolute -translate-1/2 rounded-lg border px-2.5 py-1.5 whitespace-nowrap ${root ? 'border-node-root bg-node-root font-semibold text-white' : 'border-line bg-white'}`}
      style={{ left: x, top: y }}
    >
      {children}
    </span>
  )
}

/** 編輯中的節點「訪談」，x、y 為左上角；面板在節點旁邊時顯示結果 */
function EditingNode({ x, y, width, height, result }: Box & { result: boolean }) {
  return (
    <span
      className="absolute box-border flex items-center justify-center rounded-lg border-2 border-accent bg-white leading-6 whitespace-nowrap"
      style={{ left: x, top: y, width, height }}
    >
      <span>{result ? RESULT : SOURCE}</span>
    </span>
  )
}

const CARD = { width: 720, height: 320, scale: 84 / 720 }
/** 卡片縮圖中「訪談」與面板的位置 */
const CARD_BOXES: Record<PanelPosition, { node: [number, number]; panel: Box }> = {
  nodeRight: { node: [110, 34], panel: { x: 272, y: 20, width: 440, height: 280 } },
  nodeBelow: { node: [150, 12], panel: { x: 150, y: 80, width: 440, height: 230 } },
  left: { node: [470, 60], panel: { x: 10, y: 10, width: 320, height: 300 } },
  right: { node: [150, 60], panel: { x: 390, y: 10, width: 320, height: 300 } },
  bottom: { node: [300, 30], panel: { x: 10, y: 126, width: 700, height: 184 } },
  floating: { node: [120, 60], panel: { x: 340, y: 18, width: 320, height: 284 } },
}

/** 電腦卡片的縮圖 */
export function WayThumbnail({ position, mode }: EditWay) {
  const { node, panel } = CARD_BOXES[position]
  const [x, y] = node
  return (
    <span className="relative block h-9.5 w-21 overflow-hidden">
      <Scaled {...CARD}>
        <Lines paths={[curve(x - 60, y + 88, x, y + 30), curve(x - 60, y + 88, x + 10, y + 165)]} />
        <Node x={x - 70} y={y + 88}>
          需求
        </Node>
        <Node x={x + 40} y={y + 165}>
          規格
        </Node>
        <EditingNode x={x} y={y} width={146} height={58} result={isBeside(position)} />
        <PanelSample box={panel} position={position} mode={mode} />
      </Scaled>
    </span>
  )
}

/** 手機卡片的縮圖：只露出面板的上半部 */
export function PhoneThumbnail({ mode }: { mode: PanelMode }) {
  return (
    <Scaled {...PHONE} scale={90 / PHONE.width}>
      <PhoneSample mode={mode} />
    </Scaled>
  )
}

const STAGE = { width: 740, height: 590 }
/** 面板縮小的比例，以及大範例中的位置（left、top 為縮小後）；map 為心智圖往右移的距離 */
const PANEL_SCALE = 0.7
const STAGE_BOXES: Record<PanelPosition, { left: number; top: number; width: number; height: number; map?: number }> = {
  nodeRight: { left: 357, top: 104, width: 380, height: 300 },
  nodeBelow: { left: 215, top: 184, width: 380, height: 300 },
  left: { left: 12, top: 12, width: 380, height: 808, map: 290 },
  right: { left: 462, top: 12, width: 380, height: 808 },
  bottom: { left: 12, top: 368, width: 1022, height: 300 },
  floating: { left: 404, top: 80, width: 380, height: 460 },
}

/** 電腦的大範例：目前選擇的編輯方式實際的樣子；放不下時等比例縮小 */
export function WayStage({ position, mode }: EditWay) {
  const [ref, size] = useElementSize()
  const { left, top, width, height, map = 0 } = STAGE_BOXES[position]
  return (
    <div ref={ref} className="sticky top-0 aspect-740/590 max-w-185 min-w-0 flex-1 overflow-hidden rounded-xl bg-sidebar">
      {size && (
        <Scaled {...STAGE} scale={size.width / STAGE.width}>
          <span className="absolute inset-0 block text-13" style={{ left: map }}>
            <Lines
              paths={[
                curve(110, 250, 180, 180),
                curve(110, 250, 180, 340),
                curve(180, 180, 215, 140),
                curve(180, 180, 270, 262),
                curve(180, 340, 270, 310),
                curve(180, 340, 270, 372),
              ]}
            />
            <Node x={100} y={250} root>
              專案規劃
            </Node>
            <Node x={180} y={180}>
              需求
            </Node>
            <Node x={180} y={340}>
              設計
            </Node>
            <Node x={270} y={262}>
              規格
            </Node>
            <Node x={270} y={310}>
              原型
            </Node>
            <Node x={270} y={372}>
              配色
            </Node>
            <EditingNode x={215} y={110} width={130} height={60} result={isBeside(position)} />
          </span>
          <span className="absolute block" style={{ left, top }}>
            <Scaled width={width} height={height} scale={PANEL_SCALE}>
              <PanelSample box={{ x: 0, y: 0, width, height }} position={position} mode={mode} />
            </Scaled>
          </span>
        </Scaled>
      )}
    </div>
  )
}

/** 手機外框在範例區中的上下留白，以及最大的比例 */
const PHONE_MARGIN = 14
const PHONE_MAX_SCALE = 0.53

/** 手機的大範例；高度不夠時等比例縮小 */
export function PhoneStage({ mode }: { mode: PanelMode }) {
  const [ref, size] = useElementSize()
  const scale = size ? Math.min(PHONE_MAX_SCALE, (size.height - PHONE_MARGIN * 2) / PHONE.height) : 0
  return (
    <div ref={ref} className="m-3 flex min-h-60 flex-1 items-center justify-center rounded-xl bg-sidebar">
      <span className="relative block overflow-hidden rounded-xl outline-2 outline-accent" style={{ width: PHONE.width * scale, height: PHONE.height * scale }}>
        <Scaled {...PHONE} scale={scale}>
          <PhoneSample mode={mode} />
        </Scaled>
      </span>
    </div>
  )
}
