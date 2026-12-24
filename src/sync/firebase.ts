import { initializeApp } from 'firebase/app'
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { initializeFirestore } from 'firebase/firestore'

/** 網頁版設定值本來就公開；資料由 Firestore 規則限制只有本人能讀寫 */
const app = initializeApp({
  apiKey: 'AIzaSyDozabErZOZX2mFasXEbzqH1368nfq15Tc',
  authDomain: 'sprout-e8f59.firebaseapp.com',
  projectId: 'sprout-e8f59',
  storageBucket: 'sprout-e8f59.firebasestorage.app',
  messagingSenderId: '371943457838',
  appId: '1:371943457838:web:a0729d68f7db0e61b40bbf',
})

const auth = getAuth(app)

export const firestore = initializeFirestore(app, { ignoreUndefinedProperties: true })

export async function signIn() {
  await signInWithPopup(auth, new GoogleAuthProvider())
}

/** 使用者自己關閉或取消登入視窗（含重複開啟時取消前一個） */
const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']

/** 切換帳號：每次都列出 Google 帳號；選好後由 watchUser 通知，取消時維持目前帳號 */
export async function switchAccount() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  try {
    await signInWithPopup(auth, provider)
  } catch (error) {
    if (!CANCELLED.includes((error as { code?: string }).code ?? '')) throw error
  }
}

export const signOutUser = () => signOut(auth)

export const watchUser = (callback: (user: User | null) => void) => onAuthStateChanged(auth, callback)
