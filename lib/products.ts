export type Product = {
  id: string
  name: string
  category: string
  description: string
  price: number
  unit: string
  image: string
  badge?: string
  sizes?: { label: string; price: number }[]
}

const photo = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1000&q=85`

// The homepage menu and cart share this single, editable menu list.
export const products: Product[] = [
  { id: 'cinnamon-roll', name: 'Cinnamon Roll with Frosting', category: 'Bakes', description: 'Soft, warm rolls with creamy vanilla frosting.', price: 130, unit: 'PER ROLL', image: photo('photo-1509365465985-25d11c17e812') },
  { id: 'classic-tiramisu', name: 'Classic Tiramisu', category: 'Desserts', description: 'Layers of coffee-soaked biscuits and mascarpone cream.', price: 220, unit: 'PER BOX', image: photo('photo-1571877227200-a0d98ea607e9') },
  { id: 'rasmalai-tiramisu', name: 'Rasmalai Tiramisu', category: 'Desserts', description: 'A desi twist to a classic favourite.', price: 240, unit: 'PER BOX', image: photo('photo-1578985545062-69928b1d9587') },
  { id: 'ferrero-tiramisu', name: 'Ferrero Nutella Tiramisu', category: 'Desserts', description: 'Rich layers with Nutella & Ferrero goodness.', price: 260, unit: 'PER BOX', image: photo('photo-1557979619-445218f326b9') },
  { id: 'coconut-cheesecake', name: 'Coconut Cheesecake', category: 'Desserts', description: 'Creamy cheesecake with a tropical coconut touch.', price: 280, unit: 'PER SLICE', image: photo('photo-1533134242443-d4fd215305ad'), badge: 'SIGNATURE' },
  { id: 'choc-chip-cookies', name: 'Chocolate Chip Cookies', category: 'Cookies', description: 'Classic, chewy & loaded with chocolate chips.', price: 120, unit: 'FOR 4 PCS', image: photo('photo-1499636136210-6f4ee915583e') },
  { id: 'nutella-cookies', name: 'Nutella Stuffed Chocolate Cookies', category: 'Cookies', description: 'Soft chocolate cookies with a luscious Nutella center.', price: 150, unit: 'FOR 4 PCS', image: photo('photo-1558961363-fa8fdf82db35') },
  { id: 'coconut-laddu', name: 'Coconut Laddu', category: 'Sweets', description: 'Traditional, delicious & wholesome.', price: 100, unit: 'FOR 6 PCS', image: photo('photo-1590080877777-3e0b3a650352') },
]

export const categories = ['All treats', 'Bakes', 'Desserts', 'Cookies', 'Sweets']
