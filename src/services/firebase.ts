import { initializeApp, type FirebaseApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check'
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai'

/**
 * Firebase bootstrap. Config comes only from Vite env vars (see .env.example).
 * Nothing secret lives here: a Firebase web config identifies the project, and
 * access is enforced by App Check, Auth and Firestore rules.
 */

const env = import.meta.env

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
}

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
)

const recaptchaSiteKey = env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY as string | undefined

export type AppCheckStatus = 'not-configured' | 'debug' | 'recaptcha-enterprise'

let app: FirebaseApp | null = null
let appCheck: AppCheck | null = null
let ai: AI | null = null
let appCheckStatus: AppCheckStatus = 'not-configured'

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null
  if (app) return app
  app = initializeApp(firebaseConfig)

  if (recaptchaSiteKey) {
    if (import.meta.env.DEV && env.VITE_APPCHECK_DEBUG === 'true') {
      // Official debug-provider switch: the SDK prints a debug token to the console,
      // which must be registered in the Firebase console. Never enabled in production builds.
      ;(self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true
      appCheckStatus = 'debug'
    } else {
      appCheckStatus = 'recaptcha-enterprise'
    }
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true,
    })
  }
  return app
}

export function getAppCheck(): AppCheck | null {
  getFirebaseApp()
  return appCheck
}

export function getAppCheckStatus(): AppCheckStatus {
  getFirebaseApp()
  return appCheckStatus
}

export function getFirebaseAI(): AI | null {
  const a = getFirebaseApp()
  if (!a) return null
  if (!ai) ai = getAI(a, { backend: new GoogleAIBackend() })
  return ai
}

export const cloudModelName: string =
  (env.VITE_GEMINI_CLOUD_MODEL as string | undefined) || 'gemini-3.5-flash-lite'
