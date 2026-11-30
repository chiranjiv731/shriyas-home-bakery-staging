'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AdminApiError, getAdminInquiry, updateAdminInquiry, type InquiryDetail, type InquiryStatus } from '@/lib/admin-api'
import { useAdminAuth } from '@/components/admin/admin-auth-provider'
import { AdminNavigation } from '@/components/admin/admin-navigation'

const STATUS_OPTIONS: InquiryStatus[] = ['new', 'contacted', 'quoted', 'accepted', 'declined', 'converted']
const INQUIRY_LIST_HREF = '/admin?view=inquiries'

function display(value: string | null | undefined) {
  return value && value.trim() ? value : '—'
}

function formatDate(value: string, includeTime = false) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', includeTime
    ? { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}

function currentInquiryId(): string | null {
  if (typeof window === 'undefined') return null
  const ids = new URLSearchParams(window.location.search).getAll('id')
  return ids.length === 1 && ids[0].trim() ? ids[0] : null
}

function SessionRequired({ message }: { message: string }) {
  return <main className="admin-login-wrap"><section className="admin-session-state"><h1>Admin sign in required</h1><p>{message}</p><a className="admin-button admin-button-primary" href="/admin">Go to admin sign in</a></section></main>
}

export default function InquiryDetailPage() {
  const { session, loading: authLoading, configError } = useAdminAuth()
  const [id, setId] = useState<string | null>(null)
  const [inquiry, setInquiry] = useState<InquiryDetail | null>(null)
  const [status, setStatus] = useState<InquiryStatus>('new')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [forbidden, setForbidden] = useState(false)

  useEffect(() => {
    const inquiryId = currentInquiryId()
    setId(inquiryId)
    if (!inquiryId) {
      setError('A valid inquiry ID is required to open this page.')
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (authLoading || !session || !id) return
    let active = true
    setLoading(true)
    setError(null)
    setForbidden(false)
    getAdminInquiry(id).then(result => {
      if (!active) return
      setInquiry(result)
      setStatus(result.status)
      setNotes(result.admin_notes ?? '')
    }).catch(reason => {
      if (!active) return
      setInquiry(null)
      const isForbidden = reason instanceof AdminApiError && reason.status === 403
      setForbidden(isForbidden)
      setError(reason instanceof Error ? reason.message : 'Inquiry details could not be loaded.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [authLoading, session?.access_token, session, id])

  async function saveStatus() {
    if (!inquiry || saving) return
    setSaving(true)
    setError(null)
    setSuccess(null)
    try {
      const updated = await updateAdminInquiry({ id: inquiry.id, status })
      setInquiry(updated)
      setStatus(updated.status)
      setSuccess('Inquiry status saved.')
    } catch (reason) {
      const isForbidden = reason instanceof AdminApiError && reason.status === 403
      setForbidden(isForbidden)
      setError(reason instanceof Error ? reason.message : 'Status could not be saved. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function saveNotes() {
    if (!inquiry || saving) return
    setSaving(true)
    setError(null)
    setSuccess(null)
    try {
      const updated = await updateAdminInquiry({ id: inquiry.id, admin_notes: notes })
      setInquiry(updated)
      setNotes(updated.admin_notes ?? '')
      setSuccess('Admin notes saved.')
    } catch (reason) {
      const isForbidden = reason instanceof AdminApiError && reason.status === 403
      setForbidden(isForbidden)
      setError(reason instanceof Error ? reason.message : 'Notes could not be saved. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (authLoading) return <main className="admin-login-wrap"><div className="admin-state" role="status">Checking sign-in…</div></main>
  if (!session) return <SessionRequired message={configError ?? 'Sign in to the authorized admin account to view this inquiry.'} />
  if (loading) return <main className="admin-page"><header className="admin-topbar"><Link className="admin-brand" href="/">Shriya&apos;s <span>Home Bakery</span></Link></header><section className="admin-content"><div className="admin-state" role="status">Loading inquiry…</div></section></main>
  if (forbidden) return <main className="admin-page"><header className="admin-topbar"><Link className="admin-brand" href="/">Shriya&apos;s <span>Home Bakery</span></Link><Link className="admin-button admin-button-quiet" href={INQUIRY_LIST_HREF}>Return to inquiries</Link></header><section className="admin-content"><div className="admin-alert admin-alert-strong" role="alert">{error}</div><div className="admin-state"><h2>Access restricted</h2><p>This account is not authorized to view admin inquiries.</p></div></section></main>
  if (!inquiry) return <main className="admin-page"><header className="admin-topbar"><Link className="admin-brand" href="/">Shriya&apos;s <span>Home Bakery</span></Link></header><section className="admin-content"><Link className="admin-back" href={INQUIRY_LIST_HREF}>← Back to inquiries</Link><div className="admin-alert" role="alert">{error ?? 'Inquiry details could not be loaded.'}<Link href={INQUIRY_LIST_HREF}>Return to inquiries</Link></div></section></main>

  return <main className="admin-page">
    <header className="admin-topbar"><Link className="admin-brand" href="/">Shriya&apos;s <span>Home Bakery</span></Link><AdminNavigation active="inquiries" /><div className="admin-topbar-actions"><span>{session.user.email}</span><Link className="admin-button admin-button-quiet" href={INQUIRY_LIST_HREF}>Inquiry list</Link></div></header>
    <section className="admin-content admin-detail">
      <Link className="admin-back" href={INQUIRY_LIST_HREF}>← Back to inquiries</Link>
      <div className="admin-detail-heading"><div><p className="admin-eyebrow">CUSTOM CAKE INQUIRY</p><h1>{inquiry.customer_name}</h1><p className="admin-detail-ref">{inquiry.reference_number} · Submitted {formatDate(inquiry.created_at, true)}</p></div><span className={`admin-status admin-status-${inquiry.status}`}>{inquiry.status}</span></div>
      {(error || success) && <div className={`admin-alert ${error ? '' : 'admin-feedback'}`} role={error ? 'alert' : 'status'}>{error ?? success}</div>}
      <div className="admin-detail-grid">
        <section className="admin-panel"><h2>Customer &amp; cake details</h2><dl className="admin-detail-list">
          <div><dt>Customer</dt><dd>{inquiry.customer_name}</dd></div><div><dt>Phone</dt><dd><a href={`tel:${inquiry.customer_phone}`}>{inquiry.customer_phone}</a></dd></div>
          <div><dt>Occasion</dt><dd>{display(inquiry.occasion)}</dd></div><div><dt>Preferred date</dt><dd>{formatDate(inquiry.preferred_date)}</dd></div>
          <div><dt>Flavour</dt><dd>{display(inquiry.flavour)}</dd></div><div><dt>Size</dt><dd>{display(inquiry.size_label)}</dd></div>
          <div className="admin-detail-wide"><dt>Cake message</dt><dd>{display(inquiry.cake_message)}</dd></div><div className="admin-detail-wide"><dt>Additional instructions</dt><dd>{display(inquiry.instructions)}</dd></div>
          <div><dt>Submitted</dt><dd>{formatDate(inquiry.created_at, true)}</dd></div><div><dt>Last updated</dt><dd>{formatDate(inquiry.updated_at, true)}</dd></div>
        </dl></section>
        <div className="admin-detail-controls">
          <section className="admin-panel"><h2>Inquiry status</h2><label className="admin-field">Status<select disabled={saving} value={status} onChange={event => { setStatus(event.target.value as InquiryStatus); setSuccess(null) }}>{STATUS_OPTIONS.map(option => <option value={option} key={option}>{option}</option>)}</select></label><button className="admin-button admin-button-primary" type="button" onClick={() => void saveStatus()} disabled={saving || status === inquiry.status}>{saving ? 'Saving…' : 'Save status'}</button></section>
          <section className="admin-panel admin-note-field"><h2>Internal admin notes</h2><label className="admin-field" htmlFor="admin-notes">Notes<textarea id="admin-notes" disabled={saving} maxLength={3000} value={notes} onChange={event => { setNotes(event.target.value); setSuccess(null) }} placeholder="Add internal notes for the bakery team…"/><span className="admin-note-meta"><span>Visible to authorized admins only</span><span>{notes.length}/3000</span></span></label><button className="admin-button admin-button-primary" type="button" onClick={() => void saveNotes()} disabled={saving || notes === (inquiry.admin_notes ?? '')}>{saving ? 'Saving…' : 'Save notes'}</button></section>
        </div>
      </div>
    </section>
  </main>
}
