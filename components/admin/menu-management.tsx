'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { AdminApiError, listAdminProducts, removeAdminProductImage, saveAdminProduct, uploadAdminProductImage, verifyAdminAccess, type AdminProduct, type AdminProductInput } from '@/lib/admin-api'
import { useAdminAuth } from '@/components/admin/admin-auth-provider'
import { AdminNavigation } from '@/components/admin/admin-navigation'

const PAGE_SIZE = 20
const CATEGORIES: AdminProduct['category'][] = ['Bakes', 'Desserts', 'Cookies', 'Sweets']
const IMAGE_BUCKET = 'bakery-product-images'

type Draft = {
  slug: string
  name: string
  category: AdminProduct['category']
  description: string
  price: string
  unit_label: string
  image_url: string
  image_alt: string
  badge: string
  sort_order: string
  is_available: boolean
  is_visible: boolean
}

type UploadedImage = { path: string; url: string }

const emptyDraft = (): Draft => ({ slug: '', name: '', category: 'Bakes', description: '', price: '', unit_label: '', image_url: '', image_alt: '', badge: '', sort_order: '0', is_available: true, is_visible: true })

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function formatPrice(value: number) {
  return `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

function managedImagePath(value: string): string | null {
  try {
    const url = new URL(value)
    const match = url.pathname.match(new RegExp(`/storage/v1/object/public/${IMAGE_BUCKET}/(products/[0-9a-f-]+\\.(?:jpg|png|webp))$`, 'i'))
    return match && !url.search && !url.hash ? match[1] : null
  } catch {
    return null
  }
}

function imageFileError(file: File): string | null {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) return 'Choose a JPEG, PNG, or WebP image.'
  if (file.size < 1 || file.size > 5 * 1024 * 1024) return 'Choose an image smaller than 5 MB.'
  return null
}

export default function MenuManagement() {
  const { session, signOut } = useAdminAuth()
  const [access, setAccess] = useState<'checking' | 'authorized' | 'denied' | 'unavailable'>('checking')
  const [accessError, setAccessError] = useState('')
  const [accessRetry, setAccessRetry] = useState(0)
  const [products, setProducts] = useState<AdminProduct[]>([])
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(0)
  const [total, setTotal] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [availability, setAvailability] = useState<'' | 'available' | 'unavailable'>('')
  const [visibility, setVisibility] = useState<'' | 'visible' | 'hidden'>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [editorOpen, setEditorOpen] = useState(false)
  const [current, setCurrent] = useState<AdminProduct | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [uploadedImage, setUploadedImage] = useState<UploadedImage | null>(null)
  const [preview, setPreview] = useState('')
  const [imageError, setImageError] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => () => {
    if (preview.startsWith('blob:')) URL.revokeObjectURL(preview)
  }, [preview])

  useEffect(() => {
    let active = true
    setAccess('checking')
    verifyAdminAccess().then(() => { if (active) setAccess('authorized') }).catch(reason => {
      if (!active) return
      const denied = reason instanceof AdminApiError && reason.status === 403
      setAccess(denied ? 'denied' : 'unavailable')
      setAccessError(denied ? 'This account is not on the admin allowlist.' : 'Admin access could not be verified. Check your connection and try again.')
    })
    return () => { active = false }
  }, [session?.access_token, accessRetry])

  useEffect(() => {
    setPage(1)
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => { setPage(1) }, [category, availability, visibility])

  const loadProducts = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await listAdminProducts({ page, pageSize: PAGE_SIZE, search, category, availability, visibility })
      setProducts(result.products)
      setTotal(result.pagination.total)
      setPageCount(result.pagination.totalPages)
    } catch (reason) {
      setProducts([])
      setTotal(0)
      setPageCount(0)
      setError(reason instanceof Error ? reason.message : 'Products could not be loaded. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [page, search, category, availability, visibility])

  useEffect(() => {
    if (access === 'authorized') void loadProducts()
  }, [access, loadProducts, refreshKey])

  const visiblePage = useMemo(() => Math.max(1, pageCount), [pageCount])

  function openCreate() {
    setCurrent(null)
    setDraft(emptyDraft())
    setPendingFile(null)
    setUploadedImage(null)
    setPreview('')
    setImageError('')
    setNotice(null)
    setEditorOpen(true)
  }

  function openEdit(product: AdminProduct) {
    setCurrent(product)
    setDraft({ slug: product.slug, name: product.name, category: product.category, description: product.description ?? '', price: String(product.price), unit_label: product.unit_label, image_url: product.image_url ?? '', image_alt: product.image_alt ?? '', badge: product.badge ?? '', sort_order: String(product.sort_order), is_available: product.is_available, is_visible: product.is_visible })
    setPendingFile(null)
    setUploadedImage(null)
    setPreview(product.image_url ?? '')
    setImageError('')
    setNotice(null)
    setEditorOpen(true)
  }

  async function discardUnlinkedUpload() {
    if (!uploadedImage) return
    try { await removeAdminProductImage(uploadedImage.path) } catch { /* The server refuses removal if a product now references it. */ }
  }

  function closeEditor() {
    if (saving) return
    void discardUnlinkedUpload()
    setEditorOpen(false)
    setPendingFile(null)
    setUploadedImage(null)
    setPreview('')
  }

  function chooseImage(file: File | undefined) {
    if (!file) return
    const validationError = imageFileError(file)
    if (validationError) { setImageError(validationError); return }
    if (uploadedImage) void removeAdminProductImage(uploadedImage.path).catch(() => undefined)
    setUploadedImage(null)
    setPendingFile(file)
    setPreview(URL.createObjectURL(file))
    setImageError('')
  }

  function removeImage() {
    if (!window.confirm('Remove this product image? The change takes effect when you save the product.')) return
    if (uploadedImage) void removeAdminProductImage(uploadedImage.path).catch(() => undefined)
    if (preview.startsWith('blob:')) URL.revokeObjectURL(preview)
    setUploadedImage(null)
    setPendingFile(null)
    setPreview('')
    setDraft(value => ({ ...value, image_url: '' }))
    setImageError('')
    if (fileInput.current) fileInput.current.value = ''
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !editorOpen) return
    const price = Number(draft.price)
    const sortOrder = Number(draft.sort_order)
    if (!draft.name.trim() || (!current && !slugify(draft.slug || draft.name)) || !draft.unit_label.trim()) { setImageError('Complete the required product fields.'); return }
    if (!Number.isFinite(price) || price < 0 || price > 1000000 || Math.round(price * 100) !== price * 100) { setImageError('Enter a valid price up to ₹10,00,000 with at most two decimal places.'); return }
    if (!Number.isSafeInteger(sortOrder) || sortOrder < 0 || sortOrder > 1000000) { setImageError('Sort order must be a whole number between 0 and 1,000,000.'); return }
    if (!current && !pendingFile && !uploadedImage && !draft.image_url) { setImageError('Upload an image before creating the product.'); return }
    if (current?.is_visible && !draft.is_visible && !window.confirm('Hide this product from the customer storefront? It will also be unavailable to checkout.')) return
    if (current?.is_available && !draft.is_available && !window.confirm('Mark this product sold out? Customers will not be able to order it.')) return
    setSaving(true)
    setImageError('')
    setNotice(null)
    try {
      let imageUrl = draft.image_url
      let newUpload = uploadedImage
      if (pendingFile && !newUpload) {
        setUploading(true)
        newUpload = await uploadAdminProductImage(pendingFile)
        setUploadedImage(newUpload)
        setPendingFile(null)
        imageUrl = newUpload.url
        setDraft(value => ({ ...value, image_url: newUpload!.url }))
      }
      setUploading(false)
      const input: AdminProductInput = {
        slug: current ? current.slug : slugify(draft.slug || draft.name),
        name: draft.name.trim(),
        category: draft.category,
        description: draft.description.trim(),
        price,
        unit_label: draft.unit_label.trim(),
        image_url: imageUrl,
        image_alt: draft.image_alt.trim() || null,
        badge: draft.badge.trim() || null,
        sort_order: sortOrder,
        is_available: draft.is_available,
        is_visible: draft.is_visible,
      }
      if (current) await saveAdminProduct('update', { ...input, id: current.id })
      else await saveAdminProduct('create', input)
      const oldPath = current && current.image_url !== imageUrl ? managedImagePath(current.image_url) : null
      let cleanupFailed = false
      if (oldPath) {
        try { await removeAdminProductImage(oldPath) } catch { cleanupFailed = true }
      }
      setUploadedImage(null)
      setEditorOpen(false)
      setPreview('')
      setNotice({ kind: 'success', text: cleanupFailed ? 'Product saved. The previous image could not be cleaned up and may remain unused in storage.' : 'Product saved successfully.' })
      setRefreshKey(value => value + 1)
    } catch (reason) {
      setUploading(false)
      setImageError(reason instanceof Error ? reason.message : 'The product could not be saved. Your form entries are still available; please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function archiveProduct(product: AdminProduct) {
    if (saving || (!product.is_available && !product.is_visible)) return
    if (!window.confirm(`Archive “${product.name}”? It will be hidden from the storefront and unavailable to order. Existing orders and their item details will remain unchanged.`)) return
    setSaving(true)
    setNotice(null)
    try {
      await saveAdminProduct('update', {
        id: product.id,
        slug: product.slug,
        name: product.name,
        category: product.category,
        description: product.description ?? '',
        price: product.price,
        unit_label: product.unit_label,
        image_url: product.image_url ?? '',
        image_alt: product.image_alt,
        badge: product.badge,
        sort_order: product.sort_order,
        is_available: false,
        is_visible: false,
      })
      setNotice({ kind: 'success', text: `${product.name} was archived. Existing orders were not changed.` })
      setRefreshKey(value => value + 1)
    } catch (reason) {
      setNotice({ kind: 'error', text: reason instanceof Error ? reason.message : 'The product could not be archived. Please try again.' })
    } finally {
      setSaving(false)
    }
  }

  async function retryLoad() {
    await loadProducts()
  }

  return <main className="admin-page">
    <header className="admin-topbar">
      <Link className="admin-brand" href="/">Shriya&apos;s <span>Home Bakery</span></Link>
      <AdminNavigation active="menu" />
      <div className="admin-topbar-actions"><span>{session?.user.email}</span><button type="button" className="admin-button admin-button-quiet" onClick={() => void signOut()}>Sign out</button></div>
    </header>
    <section className="admin-content">
      {access === 'checking' && <section className="orders-access-state"><span className="admin-spinner"/><h1>Verifying admin access…</h1></section>}
      {access === 'denied' && <section className="orders-access-state"><h1>Access restricted</h1><p>{accessError}</p></section>}
      {access === 'unavailable' && <section className="orders-access-state"><h1>Menu management is unavailable</h1><p>{accessError}</p><button className="admin-button admin-button-primary" type="button" onClick={() => setAccessRetry(value => value + 1)}>Try again</button></section>}
      {access === 'authorized' && <>
        <div className="admin-page-heading"><div><p className="admin-eyebrow">ADMIN DASHBOARD</p><h1>Menu management</h1><p className="admin-muted">Keep the storefront menu current with your latest bakes.</p></div><button className="admin-button admin-button-primary" type="button" onClick={openCreate}>Add product</button></div>
        {notice && <div className={`admin-alert ${notice.kind === 'success' ? 'menu-success' : ''}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</div>}
        <div className="admin-toolbar menu-toolbar">
          <label className="admin-search">Search products<input type="search" placeholder="Product name" value={searchInput} onChange={event => setSearchInput(event.target.value)} /></label>
          <label className="admin-filter">Category<select value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{CATEGORIES.map(value => <option value={value} key={value}>{value}</option>)}</select></label>
          <label className="admin-filter">Availability<select value={availability} onChange={event => setAvailability(event.target.value as typeof availability)}><option value="">All availability</option><option value="available">Available</option><option value="unavailable">Sold out / unavailable</option></select></label>
          <label className="admin-filter">Storefront<select value={visibility} onChange={event => setVisibility(event.target.value as typeof visibility)}><option value="">All visibility</option><option value="visible">Shown</option><option value="hidden">Hidden</option></select></label>
        </div>
        {error && <div className="admin-alert" role="alert"><span>{error}</span><button type="button" onClick={() => void retryLoad()}>Try again</button></div>}
        <section className="admin-table-card menu-table-card" aria-label="Storefront products">
          {loading ? <div className="admin-state" role="status"><span className="admin-spinner"/>Loading products…</div>
            : error ? null
            : products.length === 0 ? <div className="admin-state"><span className="admin-empty-mark">♡</span><h2>{search || category || availability || visibility ? 'No matching products' : 'No products yet'}</h2><p>{search || category || availability || visibility ? 'Try changing a filter or search term.' : 'Add your first product to start building the storefront menu.'}</p></div>
            : <div className="admin-table-scroll"><table className="admin-table menu-table"><thead><tr><th>Image</th><th>Product</th><th>Category</th><th>Price</th><th>Availability</th><th>Storefront</th><th><span className="admin-sr-only">Edit</span></th></tr></thead><tbody>{products.map(product => <tr key={product.id}>
              <td data-label="Image">{product.image_url ? <Image className="menu-product-thumb" src={product.image_url} alt={product.image_alt || product.name} width={60} height={60} unoptimized /> : <span className="menu-product-placeholder">No image</span>}</td>
              <td data-label="Product"><strong>{product.name}</strong><small className="menu-product-slug">{product.slug}</small></td>
              <td data-label="Category">{product.category}</td><td data-label="Price">{formatPrice(product.price)} <small>/{product.unit_label}</small></td>
              <td data-label="Availability"><span className={`menu-state-pill ${product.is_available ? 'is-on' : 'is-off'}`}>{!product.is_available && !product.is_visible ? 'Archived' : product.is_available ? 'Available' : 'Sold out'}</span></td>
              <td data-label="Storefront"><span className={`menu-state-pill ${product.is_visible ? 'is-on' : 'is-off'}`}>{product.is_visible ? 'Shown' : 'Hidden'}</span></td>
              <td data-label="Edit"><button className="admin-button admin-button-quiet" type="button" onClick={() => openEdit(product)}>Edit</button>{(product.is_available || product.is_visible) && <button className="admin-button admin-button-quiet" type="button" onClick={() => void archiveProduct(product)} disabled={saving}>Archive</button>}</td>
            </tr>)}</tbody></table></div>}
        </section>
        {!loading && !error && total > 0 && <nav className="admin-pagination" aria-label="Product pages"><span>Page {page} of {visiblePage} · {total} products</span><div><button className="admin-button admin-button-quiet" type="button" onClick={() => setPage(value => Math.max(1, value - 1))} disabled={page <= 1}>Previous</button><button className="admin-button admin-button-quiet" type="button" onClick={() => setPage(value => value + 1)} disabled={page >= visiblePage}>Next</button></div></nav>}
      </>}
    </section>

    {editorOpen && <div className="menu-editor-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeEditor() }}>
      <section className="menu-editor" role="dialog" aria-modal="true" aria-labelledby="menu-editor-title">
        <header className="menu-editor-heading"><div><p className="admin-eyebrow">STOREFRONT MENU</p><h2 id="menu-editor-title">{current ? 'Edit product' : 'Add product'}</h2></div><button className="admin-button admin-button-quiet" type="button" onClick={closeEditor} disabled={saving}>Close</button></header>
        <form className="menu-product-form" onSubmit={event => void saveProduct(event)}>
          <div className="menu-image-editor"><div className="menu-image-preview">{preview ? <Image src={preview} alt="Product image preview" width={240} height={180} unoptimized /> : <span>Product image preview</span>}</div><div className="menu-image-actions"><p>JPEG, PNG, or WebP · up to 5 MB</p><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={event => chooseImage(event.target.files?.[0])} aria-label="Upload product image"/><button className="admin-button admin-button-quiet" type="button" onClick={() => fileInput.current?.click()} disabled={saving}>{draft.image_url || pendingFile ? 'Change image' : 'Upload image'}</button>{(draft.image_url || pendingFile) && <button className="admin-button admin-button-quiet menu-remove-image" type="button" onClick={removeImage} disabled={saving}>Remove image</button>}{uploading && <span className="menu-uploading" role="status"><span className="admin-spinner"/>Uploading image…</span>}</div></div>
          {!current && <label className="admin-field">Product slug<input required maxLength={100} value={draft.slug} onChange={event => setDraft(value => ({ ...value, slug: slugify(event.target.value) }))} placeholder="e.g. chocolate-truffle-cake"/><small>Used by the cart and checkout; it stays fixed after creation.</small></label>}
          <div className="menu-form-grid"><label className="admin-field">Product name<input required maxLength={100} value={draft.name} onChange={event => setDraft(value => ({ ...value, name: event.target.value, ...(!current && !value.slug ? { slug: slugify(event.target.value) } : {}) }))} /></label>
            <label className="admin-field">Category<select value={draft.category} onChange={event => setDraft(value => ({ ...value, category: event.target.value as Draft['category'] }))}>{CATEGORIES.map(value => <option value={value} key={value}>{value}</option>)}</select></label>
            <label className="admin-field">Price (₹)<input required type="number" min="0" max="1000000" step="0.01" value={draft.price} onChange={event => setDraft(value => ({ ...value, price: event.target.value }))}/></label>
            <label className="admin-field">Unit label<input required maxLength={60} value={draft.unit_label} onChange={event => setDraft(value => ({ ...value, unit_label: event.target.value }))} placeholder="per cake, box of 6…"/></label>
            <label className="admin-field">Badge (optional)<input maxLength={40} value={draft.badge} onChange={event => setDraft(value => ({ ...value, badge: event.target.value }))} placeholder="SIGNATURE"/></label>
            <label className="admin-field">Sort order<input required type="number" min="0" max="1000000" step="1" value={draft.sort_order} onChange={event => setDraft(value => ({ ...value, sort_order: event.target.value }))}/><small>Positions start at 0. Active products shift automatically to keep positions unique; a position beyond the current list places the product at the end. Hidden or sold-out products rejoin at this position when reactivated.</small></label>
            <label className="admin-field menu-form-wide">Description<textarea maxLength={1200} rows={3} value={draft.description} onChange={event => setDraft(value => ({ ...value, description: event.target.value }))}/></label>
            <label className="admin-field menu-form-wide">Image description for accessibility<input maxLength={200} value={draft.image_alt} onChange={event => setDraft(value => ({ ...value, image_alt: event.target.value }))}/></label>
          </div>
          <div className="menu-form-toggles"><label><input type="checkbox" checked={draft.is_available} onChange={event => setDraft(value => ({ ...value, is_available: event.target.checked }))}/><span>Available to order</span><small>Turn off when sold out.</small></label><label><input type="checkbox" checked={draft.is_visible} onChange={event => setDraft(value => ({ ...value, is_visible: event.target.checked }))}/><span>Show on storefront</span><small>Hidden items cannot be ordered.</small></label></div>
          {imageError && <div className="admin-alert" role="alert">{imageError}</div>}
          <div className="menu-editor-footer"><span>{current ? `Slug: ${current.slug}` : 'Products referenced by old orders are never deleted here.'}</span><button className="admin-button admin-button-primary" type="submit" disabled={saving || uploading}>{saving ? 'Saving…' : current ? 'Save changes' : 'Create product'}</button></div>
        </form>
      </section>
    </div>}
  </main>
}
