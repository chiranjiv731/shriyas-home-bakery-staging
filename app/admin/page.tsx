'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AdminApiError, listAdminInquiries, type InquiryListItem, type InquiryStatus } from '@/lib/admin-api'
import { useAdminAuth } from '@/components/admin/admin-auth-provider'
import { AdminNavigation } from '@/components/admin/admin-navigation'
import OrdersDashboard from '@/components/admin/orders-dashboard'
import MenuManagement from '@/components/admin/menu-management'
import PaymentSettings from '@/components/admin/payment-settings'

const STATUS_OPTIONS: InquiryStatus[] = ['new', 'contacted', 'quoted', 'accepted', 'declined', 'converted']
const PAGE_SIZE = 20
type AdminView = 'orders' | 'inquiries' | 'menu' | 'payments'

function getAdminViewFromLocation(): AdminView {
  const requestedView = new URLSearchParams(window.location.search).get('view')
  return requestedView === 'inquiries' || requestedView === 'menu' || requestedView === 'payments' ? requestedView : 'orders'
}

function formatDate(value: string, includeTime = false) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', includeTime
    ? { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function StatusPill({ status }: { status: InquiryStatus }) {
  return <span className={`admin-status admin-status-${status}`}>{status}</span>
}

function LoginScreen() {
  const { signIn, configError, notice } = useAdminAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    const result = await signIn(email.trim(), password)
    setSubmitting(false)
    if (result) setError(result)
  }

  return <main className="admin-login-wrap">
    <section className="admin-login-card" aria-labelledby="admin-login-title">
      <Link className="admin-brand" href="/">Shriya&apos;s <span>Home Bakery</span></Link>
      <p className="admin-eyebrow">BAKERY MANAGEMENT</p>
      <h1 id="admin-login-title">Admin sign in</h1>
      <p className="admin-muted">Sign in with your authorized bakery account to manage orders and cake inquiries.</p>
      {(error || configError || notice) && <div className="admin-alert" role="alert">{error || configError || notice}</div>}
      <form className="admin-form" onSubmit={submit}>
        <label>Email address<input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required /></label>
        <button className="admin-button admin-button-primary" type="submit" disabled={submitting || !!configError}>{submitting ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </section>
  </main>
}

function Dashboard() {
  const { session, signOut } = useAdminAuth()
  const [rows, setRows] = useState<InquiryListItem[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [forbidden, setForbidden] = useState(false)

  useEffect(() => {
    setPage(1)
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    setPage(1)
  }, [status])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    setForbidden(false)
    listAdminInquiries({ page, pageSize: PAGE_SIZE, search, status }).then(result => {
      if (!active) return
      setRows(result.inquiries)
      setTotal(result.pagination.total)
      setTotalPages(result.pagination.totalPages)
    }).catch(reason => {
      if (!active) return
      setRows([])
      setTotal(0)
      setTotalPages(0)
      const isForbidden = reason instanceof AdminApiError && reason.status === 403
      setForbidden(isForbidden)
      setError(isForbidden ? 'This account is not authorized to view admin inquiries.' : reason instanceof Error ? reason.message : 'Inquiries could not be loaded. Please try again.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [page, search, status, session?.access_token])

  async function reload() {
    setError(null)
    setForbidden(false)
    setLoading(true)
    try {
      const result = await listAdminInquiries({ page, pageSize: PAGE_SIZE, search, status })
      setRows(result.inquiries)
      setTotal(result.pagination.total)
      setTotalPages(result.pagination.totalPages)
    } catch (reason) {
      setRows([])
      const isForbidden = reason instanceof AdminApiError && reason.status === 403
      setForbidden(isForbidden)
      setError(reason instanceof Error ? reason.message : 'Inquiries could not be loaded. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return <main className="admin-page">
    <header className="admin-topbar">
      <Link className="admin-brand" href="/">Shriya&apos;s <span>Home Bakery</span></Link>
      <AdminNavigation active="inquiries" />
      <div className="admin-topbar-actions"><span>{session?.user.email}</span><button type="button" className="admin-button admin-button-quiet" onClick={() => void signOut()}>Sign out</button></div>
    </header>
    <section className="admin-content">
      <div className="admin-page-heading"><div><p className="admin-eyebrow">ADMIN DASHBOARD</p><h1>Custom cake inquiries</h1><p className="admin-muted">Review requests and keep each celebration moving.</p></div><span className="admin-count">{total} {total === 1 ? 'inquiry' : 'inquiries'}</span></div>
      <div className="admin-toolbar">
        <label className="admin-search">Search inquiries<input type="search" placeholder="Name, phone, or reference" value={searchInput} onChange={event => setSearchInput(event.target.value)} /></label>
        <label className="admin-filter">Filter by status<select value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{STATUS_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}</select></label>
      </div>
      {error && <div className={`admin-alert ${forbidden ? 'admin-alert-strong' : ''}`} role="alert"><span>{error}</span>{!forbidden && <button type="button" onClick={() => void reload()}>Try again</button>}</div>}
      <section className="admin-table-card" aria-label="Custom cake inquiry list">
        {loading ? <div className="admin-state" role="status"><span className="admin-spinner" />Loading inquiries…</div>
          : forbidden ? <div className="admin-state"><h2>Access restricted</h2><p>Your account is signed in but is not on the admin allowlist.</p></div>
          : rows.length === 0 ? <div className="admin-state"><span className="admin-empty-mark">♡</span><h2>{search || status ? 'No matching inquiries' : 'No inquiries yet'}</h2><p>{search || status ? 'Try changing your search or status filter.' : 'New custom cake requests will appear here.'}</p></div>
          : <div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Reference</th><th>Customer</th><th>Phone</th><th>Occasion</th><th>Flavour / size</th><th>Preferred date</th><th>Status</th><th>Submitted</th><th><span className="admin-sr-only">Open</span></th></tr></thead><tbody>
            {rows.map(row => <tr key={row.id}>
              <td data-label="Reference"><a className="admin-reference" href={`/admin/inquiry?id=${encodeURIComponent(row.id)}`}>{row.reference_number}</a></td>
              <td data-label="Customer">{row.customer_name}</td><td data-label="Phone"><a href={`tel:${row.customer_phone}`}>{row.customer_phone}</a></td>
              <td data-label="Occasion">{row.occasion}</td><td data-label="Flavour / size">{[row.flavour, row.size_label].filter(Boolean).join(' · ') || '—'}</td>
              <td data-label="Preferred date">{formatDate(row.preferred_date)}</td><td data-label="Status"><StatusPill status={row.status} /></td><td data-label="Submitted">{formatDate(row.created_at, true)}</td>
              <td data-label="Open"><a className="admin-open-link" href={`/admin/inquiry?id=${encodeURIComponent(row.id)}`} aria-label={`View inquiry ${row.reference_number}`}>View <span aria-hidden="true">→</span></a></td>
            </tr>)}
          </tbody></table></div>}
      </section>
      {!loading && !forbidden && (rows.length > 0 || total > 0) && <nav className="admin-pagination" aria-label="Inquiry pages"><span>Page {page} of {Math.max(totalPages, 1)}</span><div><button className="admin-button admin-button-quiet" type="button" onClick={() => setPage(value => Math.max(1, value - 1))} disabled={page <= 1}>Previous</button><button className="admin-button admin-button-quiet" type="button" onClick={() => setPage(value => value + 1)} disabled={page >= totalPages}>Next</button></div></nav>}
    </section>
  </main>
}

export default function AdminHomePage() {
  const { session, loading, configError } = useAdminAuth()
  const [view, setView] = useState<AdminView>('orders')
  useEffect(() => {
    const syncView = () => setView(getAdminViewFromLocation())
    syncView()
    window.addEventListener('popstate', syncView)
    return () => window.removeEventListener('popstate', syncView)
  }, [])
  if (loading) return <main className="admin-login-wrap"><div className="admin-state" role="status">Checking sign-in…</div></main>
  if (configError && !session) return <main className="admin-login-wrap"><div className="admin-login-card"><p className="admin-eyebrow">BAKERY MANAGEMENT</p><h1>Admin sign in</h1><div className="admin-alert" role="alert">{configError}</div></div></main>
  return session ? view === 'orders' ? <OrdersDashboard /> : view === 'inquiries' ? <Dashboard /> : view === 'menu' ? <MenuManagement /> : <PaymentSettings /> : <LoginScreen />
}
