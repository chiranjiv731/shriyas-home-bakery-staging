'use client'

import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'

type TurnstileWidgetOptions = {
  sitekey: string
  action: string
  callback: (token: string) => void
  'expired-callback': () => void
  'error-callback': () => void
}

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileWidgetOptions) => string
      reset: (widgetId?: string) => void
      remove: (widgetId: string) => void
    }
  }
}

export function TurnstileChallenge({ onToken, resetVersion, action = 'create_order', purpose = 'order' }: { onToken: (token: string) => void; resetVersion: number; action?: string; purpose?: 'order' | 'inquiry' }) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? ''
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)
  const [scriptReady, setScriptReady] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!siteKey || !scriptReady || !window.turnstile || !containerRef.current || widgetIdRef.current) return
    try {
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action,
        callback: (token) => { setFailed(false); onToken(token) },
        'expired-callback': () => onToken(''),
        'error-callback': () => { onToken(''); setFailed(true) },
      })
    } catch {
      setFailed(true)
    }
  }, [action, onToken, scriptReady, siteKey])

  useEffect(() => {
    const widgetId = widgetIdRef.current
    if (!widgetId || !window.turnstile || resetVersion === 0) return
    onToken('')
    setFailed(false)
    window.turnstile.reset(widgetId)
  }, [onToken, resetVersion])

  useEffect(() => () => {
    if (widgetIdRef.current && window.turnstile) window.turnstile.remove(widgetIdRef.current)
    widgetIdRef.current = null
  }, [])

  return <div className="turnstile-challenge" aria-live="polite">
    {siteKey ? <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setScriptReady(true)} onError={() => setFailed(true)} />
      <div ref={containerRef} />
      {failed && <small role="alert">Secure verification is unavailable. Please try again later.</small>}
    </> : <small role="alert">Secure verification is not configured. {purpose === 'inquiry' ? 'Cake inquiries' : 'Orders'} cannot be submitted yet.</small>}
  </div>
}
