import { beforeEach, describe, expect, it, vi } from 'vitest'

const { signInWithPopup, setCustomParameters } = vi.hoisted(() => ({
  signInWithPopup: vi.fn(),
  setCustomParameters: vi.fn(),
}))

vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }))
vi.mock('firebase/firestore', () => ({ initializeFirestore: () => ({}) }))
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class {
    setCustomParameters = setCustomParameters
  },
  getAuth: () => ({}),
  onAuthStateChanged: vi.fn(),
  signInWithPopup,
  signOut: vi.fn(),
}))

import { switchAccount } from './firebase'

describe('switchAccount', () => {
  beforeEach(() => vi.clearAllMocks())

  it('每次都列出 Google 帳號讓使用者選', async () => {
    signInWithPopup.mockResolvedValue({})
    await switchAccount()
    expect(setCustomParameters).toHaveBeenCalledWith({ prompt: 'select_account' })
    expect(signInWithPopup).toHaveBeenCalledTimes(1)
  })

  it.each(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])(
    '使用者取消（%s）不視為失敗',
    async (code) => {
      signInWithPopup.mockRejectedValue({ code })
      await expect(switchAccount()).resolves.toBeUndefined()
    },
  )

  it('其他錯誤（例如沒有網路）往外丟', async () => {
    const error = { code: 'auth/network-request-failed' }
    signInWithPopup.mockRejectedValue(error)
    await expect(switchAccount()).rejects.toBe(error)
  })
})
