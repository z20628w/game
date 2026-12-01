import { setTimeout as delay } from 'node:timers/promises'
import type { CDP } from './cdp'

const pageReady = `(() => {
  const skeleton = document.getElementById('skeleton-root');
  if (skeleton?.getClientRects().length) {
    const style = getComputedStyle(skeleton);
    if (style.visibility === 'visible' && Number(style.opacity) > 0) return false;
  }
  return document.readyState !== 'loading' && !!document.getElementById('root')?.firstElementChild;
})()`

export async function waitForWorkBuddyPage(
  openPage: (signal: AbortSignal) => Promise<CDP | undefined>,
  skip: AbortSignal,
  onPending: () => void,
  timeoutMs = 8000
): Promise<'ready' | 'skipped' | 'timed-out' | 'unavailable'> {
  const deadline = Date.now() + timeoutMs
  const signal = AbortSignal.any([skip, AbortSignal.timeout(timeoutMs)])
  let client: CDP | undefined
  const close = () => { client?.close(); client = undefined }
  if (skip.aborted) return 'skipped'
  signal.addEventListener('abort', close, { once: true })
  try {
    client = await openPage(signal)
    if (!client && !signal.aborted) return 'unavailable'
    let stable = 0
    let pending = false
    while (client && !signal.aborted) {
      const remaining = deadline - Date.now()
      if (remaining <= 0) break
      const response = await client.call('Runtime.evaluate', {
        expression: pageReady, returnByValue: true
      }, Math.min(600, remaining)).catch(() => undefined)
      if (signal.aborted) break
      if (response?.result?.value === true) {
        if (++stable === 2) return 'ready'
      } else {
        stable = 0
        if (!pending) { pending = true; onPending() }
      }
      await delay(150, undefined, { signal })
    }
  } catch {
    if (!signal.aborted) return 'unavailable'
  } finally {
    signal.removeEventListener('abort', close)
    close()
  }
  return skip.aborted ? 'skipped' : 'timed-out'
}
