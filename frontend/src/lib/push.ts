import { useEffect, useState } from 'react'
import { api, post } from './api'
import { isIos, standalone } from './install'

/** `install`: iPhone/iPad only allow push once the app is on the Home Screen. */
export type PushState = 'unsupported' | 'install' | 'denied' | 'off' | 'on'

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export function registerServiceWorker() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* no SW: push unavailable */ })
}

/** Which account turned push on here, so signing back in restores it and another account never inherits it. */
const pushOwner = {
  get: () => { try { return localStorage.getItem('fin.push') } catch { return null } },
  set: (v: string | null) => { try { if (v) localStorage.setItem('fin.push', v); else localStorage.removeItem('fin.push') } catch { /* private mode */ } },
}

const listeners = new Set<() => void>()
const changed = () => listeners.forEach((fn) => fn())

const keyBytes = (base64: string) => {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}
const sameKey = (a: ArrayBuffer | null, b: Uint8Array) => !a || (a.byteLength === b.length && new Uint8Array(a).every((v, i) => v === b[i]))

const currentSubscription = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null

async function pushState(): Promise<PushState> {
  if (!pushSupported()) return isIos() && !standalone() ? 'install' : 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  return Notification.permission === 'granted' && await currentSubscription() ? 'on' : 'off'
}

/** This device's push state; null while it is being read. */
export function usePush(): PushState | null {
  const [state, setState] = useState<PushState | null>(null)
  useEffect(() => {
    const read = () => { pushState().then(setState, () => setState('unsupported')) }
    read()
    listeners.add(read)
    return () => { listeners.delete(read) }
  }, [])
  return state
}

/** Subscribe this device with the server's VAPID key and register it with the API. */
async function subscribe() {
  const { key } = await api<{ key: string | null }>('/push/key')
  if (!key) throw new Error('VAPID key missing on server')
  await navigator.serviceWorker.register('/sw.js') // fails loudly where `ready` would wait forever
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  // The server's keys were replaced: the old subscription can never receive anything again.
  if (sub && !sameKey(sub.options.applicationServerKey, keyBytes(key))) { await sub.unsubscribe(); sub = null }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) })
  const json = sub.toJSON()
  await post('/push/subscribe', {
    endpoint: json.endpoint, keys: json.keys,
    contentEncoding: (PushManager as unknown as { supportedContentEncodings?: string[] }).supportedContentEncodings?.[0] ?? 'aes128gcm',
  })
}

/** Must run straight from a tap: iOS and Android refuse the permission question otherwise. */
export async function enablePush(userId: number) {
  try {
    if ((await Notification.requestPermission()) !== 'granted') return
    await subscribe()
    pushOwner.set(String(userId))
  } finally {
    changed()
  }
}

async function unsubscribe() {
  const sub = pushSupported() ? await currentSubscription() : null
  if (!sub) return
  await post('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => undefined)
  await sub.unsubscribe()
}

export async function disablePush() {
  pushOwner.set(null)
  try { await unsubscribe() } finally { changed() }
}

/** Signing out: this phone stops showing the account's alerts, until the same account signs in again. */
export async function pausePush() {
  setAppBadge(0)
  await unsubscribe().catch(() => undefined)
}

/**
 * On every app start: phones drop or rotate subscriptions quietly, and signing out other devices
 * clears them on the server, so register again. Never asks for permission.
 */
export async function syncPush(userId: number) {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return
    const sub = await currentSubscription()
    const owner = pushOwner.get() ?? (sub ? String(userId) : null) // subscriptions from before the owner was recorded
    if (owner === String(userId)) {
      await subscribe()
      pushOwner.set(owner)
    } else {
      await sub?.unsubscribe()
    }
  } catch { /* offline or server without keys: retried at the next start */ } finally {
    changed()
  }
}

/** Unread count on the installed app's icon (no-op where unsupported). */
export function setAppBadge(n: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void> }
  nav.setAppBadge?.(n).catch(() => undefined)
}
