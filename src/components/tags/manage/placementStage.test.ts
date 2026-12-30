import { describe, expect, it } from 'vitest'
import { TAG_PLACEMENTS } from '../../../core/tagTypes'
import { PLACEMENT_SLOTS, sampleTagPosition } from './placementStage'

describe('placementStage', () => {
  it('每一種位置都可以點選', () => {
    expect(PLACEMENT_SLOTS.map((slot) => slot.placement).sort()).toEqual([...TAG_PLACEMENTS].sort())
  })

  it('上下方依對齊靠左或靠右', () => {
    expect(sampleTagPosition('inside-bottom', 'start')).toEqual({ left: 'calc(50% + -97px)', top: 'calc(50% + 36px)', transform: 'translate(0, -50%)' })
    expect(sampleTagPosition('border-top', 'end')).toEqual({ left: 'calc(50% + 97px)', top: 'calc(50% + -56px)', transform: 'translate(-100%, -50%)' })
  })

  it('左右邊依對齊靠上或靠下，置中時在位置正中央', () => {
    expect(sampleTagPosition('outside-left', 'start')).toEqual({ left: 'calc(50% + -138px)', top: 'calc(50% + -48px)', transform: 'translate(-50%, 0)' })
    expect(sampleTagPosition('inside-right', 'center')).toEqual({ left: 'calc(50% + 72px)', top: 'calc(50% + 0px)', transform: 'translate(-50%, -50%)' })
  })
})
