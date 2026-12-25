import { describe, expect, it } from 'vitest'
import { formatVersion } from './version'

describe('formatVersion', () => {
  it('以本機時區顯示到分鐘', () => {
    expect(formatVersion('a1b2c3d', new Date(2026, 11, 24, 10, 30, 59))).toBe('a1b2c3d · 2026-12-24 10:30')
  })

  it('月、日、時、分補零', () => {
    expect(formatVersion('0f0f0f0', new Date(2027, 0, 5, 7, 3))).toBe('0f0f0f0 · 2027-01-05 07:03')
  })
})
