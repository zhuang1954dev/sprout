import { useState } from 'react'
import { createFunctionBarStorage } from '../../storage/functionBar'

const barStorage = createFunctionBarStorage()

/** 是否顯示功能列：開啟時沿用這台裝置上次的選擇，切換時記住 */
export function useFunctionBar(): { shown: boolean; toggle: () => void } {
  const [shown, setShown] = useState(() => barStorage.get())
  return {
    shown,
    toggle: () => {
      barStorage.set(!shown)
      setShown(!shown)
    },
  }
}
