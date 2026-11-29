import { getSupabaseBrowserClient } from './client'
import type { Product } from '@/lib/products'
import { siteContentDefaults } from '@/lib/config'
export type PublicProduct = { id: string; slug: string; name: string; category: string; description: string | null; price: number; unit_label: string | null; image_url: string | null; image_alt: string | null; badge: string | null; sort_order: number; is_available: boolean }
export async function fetchPublicCatalog(): Promise<PublicProduct[]> {
  const { data, error } = await getSupabaseBrowserClient().functions.invoke('public-catalog', { method: 'GET' })
  if (error) throw new Error('Could not load products')
  if (!data || !Array.isArray(data.products)) throw new Error('Unexpected product response')
  return data.products as PublicProduct[]
}

export type CreateOrderInput = {
  customer_name: string
  customer_phone: string
  fulfilment: 'home_delivery' | 'self_pickup'
  delivery_address: string | null
  needed_by: string
  customer_notes: string | null
  payment_method: 'upi' | 'pickup'
  submission_key: string
  turnstile_token: string
  items: { slug: string; quantity: number }[]
}

export type CreatedOrder = {
  order_number: string
  subtotal: number
  items: { product_name: string; quantity: number; unit_price: number; line_total: number }[]
  duplicate: boolean
}

export async function createCustomerOrder(input: CreateOrderInput): Promise<CreatedOrder> {
  const { data, error } = await getSupabaseBrowserClient().functions.invoke('create-order', { method: 'POST', body: input })
  if (error) {
    let message = 'We could not place your order right now. Your bag is still saved; please try again.'
    let code = 'order_failed'
    try {
      const response = error.context
      if (response instanceof Response) {
        const result = await response.clone().json() as { error?: { code?: unknown; message?: unknown } }
        if (typeof result.error?.message === 'string') message = result.error.message
        if (typeof result.error?.code === 'string') code = result.error.code
      }
    } catch { /* Keep the safe fallback for non-JSON function/network errors. */ }
    throw Object.assign(new Error(message), { code })
  }
  if (!data || typeof data !== 'object' || typeof data.order_number !== 'string' || typeof data.subtotal !== 'number' || !Number.isFinite(data.subtotal) || !Array.isArray(data.items) || data.items.length === 0) {
    throw new Error('We could not confirm your order. Your bag is still saved; please try again.')
  }
  if (!data.items.every((item: unknown) => typeof item === 'object' && item !== null &&
    typeof (item as CreatedOrder['items'][number]).product_name === 'string' &&
    Number.isSafeInteger((item as CreatedOrder['items'][number]).quantity) &&
    typeof (item as CreatedOrder['items'][number]).unit_price === 'number' && Number.isFinite((item as CreatedOrder['items'][number]).unit_price) &&
    typeof (item as CreatedOrder['items'][number]).line_total === 'number' && Number.isFinite((item as CreatedOrder['items'][number]).line_total))) {
    throw new Error('We could not confirm your order. Your bag is still saved; please try again.')
  }
  return data as CreatedOrder
}

export type CreateCustomCakeInquiryInput = {
  customer_name: string
  customer_phone: string
  occasion: string
  flavour: string | null
  size_label: string | null
  preferred_date: string
  cake_message: string | null
  instructions: string | null
  turnstile_token: string
}

export type CreatedCustomCakeInquiry = { reference_number: string }

export async function createCustomCakeInquiry(
  input: CreateCustomCakeInquiryInput,
): Promise<CreatedCustomCakeInquiry> {
  const { data, error } = await getSupabaseBrowserClient().functions.invoke(
    'create-custom-cake-inquiry',
    { method: 'POST', body: input },
  )
  if (error) {
    let message = 'We could not confirm your inquiry. Please contact the bakery before trying again.'
    try {
      const response = error.context
      if (response instanceof Response) {
        const result = await response.clone().json() as { error?: { message?: unknown } }
        if (typeof result.error?.message === 'string') message = result.error.message
      }
    } catch { /* Use the generic message for network and non-JSON errors. */ }
    throw new Error(message)
  }
  if (!data || typeof data !== 'object' ||
    typeof data.reference_number !== 'string' || !data.reference_number.trim()) {
    throw new Error('We could not confirm your inquiry. Please contact the bakery before sending it again.')
  }
  return { reference_number: data.reference_number }
}

export function toStorefrontProduct(product: PublicProduct): Product {
  return {
    // Keep the stable slug as the cart key so existing local carts remain compatible.
    id: product.slug,
    name: product.name,
    category: product.category,
    description: product.description ?? '',
    price: Number(product.price),
    unit: product.unit_label ?? '',
    image: product.image_url ?? '',
    imageAlt: product.image_alt ?? product.name,
    badge: product.badge ?? undefined,
  }
}
export type PublicSiteContent = { key: string; value: unknown }
export async function fetchPublicSiteContent(): Promise<PublicSiteContent[]> {
  const { data, error } = await getSupabaseBrowserClient().functions.invoke('public-site-content', { method: 'GET' })
  if (error) throw new Error('Could not load website content')
  if (!data || !Array.isArray(data.content)) throw new Error('Unexpected content response')
  return data.content as PublicSiteContent[]
}

type WebsiteContent = typeof siteContentDefaults

function mergeContentValue<T>(fallback: T, candidate: unknown): T {
  if (typeof fallback === 'string') return (typeof candidate === 'string' ? candidate : fallback) as T
  if (Array.isArray(fallback)) {
    if (!Array.isArray(candidate)) return fallback
    const template = fallback[0]
    if (template === undefined) return (candidate.length === 0 ? candidate : fallback) as T
    return candidate.map(value => mergeContentValue(template, value)) as T
  }
  if (typeof fallback === 'object' && fallback !== null) {
    if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) return fallback
    const fallbackRecord = fallback as Record<string, unknown>
    const candidateRecord = candidate as Record<string, unknown>
    const result: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(fallbackRecord)) result[key] = mergeContentValue(value, candidateRecord[key])
    return result as T
  }
  return (typeof candidate === typeof fallback ? candidate : fallback) as T
}

export function mergePublicSiteContent(rows: PublicSiteContent[]): WebsiteContent {
  const remote = Object.fromEntries(rows.filter(row => typeof row.key === 'string').map(row => [row.key, row.value]))
  return mergeContentValue(siteContentDefaults, remote) as WebsiteContent
}
