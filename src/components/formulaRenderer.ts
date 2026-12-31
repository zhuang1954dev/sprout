import { createContext, useContext } from 'react'
import { formulaView } from './contentDom'

/** 節點內容中公式的顯示方式；編輯面板的渲染結果用來顯示還沒打完的公式 */
const FormulaRendererContext = createContext(formulaView)

export const FormulaRendererProvider = FormulaRendererContext.Provider
export const useFormulaRenderer = () => useContext(FormulaRendererContext)
