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
