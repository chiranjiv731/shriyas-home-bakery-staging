export type Product = {
  id: string
  name: string
  category: string
  description: string
  price: number
  unit: string
  image: string
  imageAlt: string
  badge?: string
  sizes?: { label: string; price: number }[]
}

// Product data is loaded from the public Supabase catalog; this list preserves the approved filter order.
export const categories = ['All treats', 'Bakes', 'Desserts', 'Cookies', 'Sweets']
