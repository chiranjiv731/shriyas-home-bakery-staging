type TurnstileResult = 'verified' | 'rejected' | 'unavailable'

export async function verifyTurnstile(
  token: string,
  expectedAction = 'create_order',
): Promise<TurnstileResult> {
  const secret = Deno.env.get('TURNSTILE_SECRET_KEY')
  const allowedHostnames = (Deno.env.get('TURNSTILE_ALLOWED_HOSTNAMES') ?? '')
    .split(',')
    .map((hostname) => hostname.trim().toLowerCase())
    .filter(Boolean)
  if (!secret || allowedHostnames.length === 0) return 'unavailable'
  if (!token || token.length > 2048) return 'rejected'

  try {
    const form = new URLSearchParams({ secret, response: token })
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return 'unavailable'
    const result: unknown = await response.json()
    if (typeof result !== 'object' || result === null) return 'unavailable'
    const verification = result as Record<string, unknown>
    if (verification.success !== true) {
      const codes = verification['error-codes']
      if (Array.isArray(codes) && codes.includes('internal-error')) return 'unavailable'
      return 'rejected'
    }
    if (typeof verification.hostname !== 'string' || !allowedHostnames.includes(verification.hostname.toLowerCase())) return 'rejected'
    if (verification.action !== expectedAction) return 'rejected'
    return 'verified'
  } catch {
    return 'unavailable'
  }
}

export async function phoneRateLimitDigest(phone: string): Promise<string> {
  const secret = Deno.env.get('ORDER_RATE_LIMIT_HMAC_SECRET')
  if (!secret || secret.length < 32) throw new Error('Rate limit configuration unavailable')
  const normalizedPhone = phone.replace(/\D/g, '')
  if (!normalizedPhone) throw new Error('Rate limit identity unavailable')
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(normalizedPhone))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
