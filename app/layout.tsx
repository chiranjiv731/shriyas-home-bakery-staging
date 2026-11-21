import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = { title: "Shriya's Home Bakery | Pure Veg · Baked with Love", description: 'Freshly baked, pure vegetarian cakes and treats for your sweetest moments.' }
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html> }
