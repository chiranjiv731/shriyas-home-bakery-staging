'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useEffect, useState, type FormEvent } from 'react'
import { useAdminAuth } from '@/components/admin/admin-auth-provider'
import { AdminNavigation } from '@/components/admin/admin-navigation'
import { AdminApiError, fetchAdminPaymentSettings, removeAdminPaymentQr, saveAdminPaymentSettings, uploadAdminPaymentQr, type AdminPaymentSettings } from '@/lib/admin-api'

const UPI_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{1,63}@[a-z0-9][a-z0-9.-]{1,63}$/i

export default function PaymentSettings() {
  const { session, signOut } = useAdminAuth()
  const [settings, setSettings] = useState<AdminPaymentSettings | null>(null)
  const [upiId, setUpiId] = useState('')
  const [upiEnabled, setUpiEnabled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function reload() {
    setLoading(true)
    setError('')
    try {
      const result = await fetchAdminPaymentSettings()
      setSettings(result)
      setUpiId(result.upi_id ?? '')
      setUpiEnabled(result.upi_enabled)
    } catch (reason) {
      setError(reason instanceof AdminApiError && reason.status === 403 ? 'This account is not authorized to manage payment settings.' : reason instanceof Error ? reason.message : 'Payment settings could not be loaded.')
    } finally { setLoading(false) }
  }

  useEffect(() => { void reload() }, [session?.access_token])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const normalizedId = upiId.trim() || null
    if (normalizedId && !UPI_ID_PATTERN.test(normalizedId)) {
      setError('Enter a valid UPI ID, such as name@bank.')
      return
    }
    if (upiEnabled && (!normalizedId || !settings?.qr_image_path)) {
      setError('Add a valid UPI ID and QR image before enabling UPI.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await saveAdminPaymentSettings({ upi_id: normalizedId, upi_enabled: upiEnabled })
      setSettings(result)
      setUpiId(result.upi_id ?? '')
      setUpiEnabled(result.upi_enabled)
      setNotice('Payment settings saved.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Payment settings could not be saved. Please try again.')
    } finally { setSaving(false) }
  }

  async function upload(file: File | undefined) {
    if (!file || saving) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await uploadAdminPaymentQr(file)
      setSettings(result)
      setUpiEnabled(result.upi_enabled)
      setNotice('QR image saved. Review the UPI details, then explicitly enable UPI when they are verified.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The QR image could not be uploaded.')
    } finally { setSaving(false) }
  }

  async function removeQr() {
    if (!settings?.qr_image_path || saving || !window.confirm('Remove the saved payment QR image? UPI will be disabled.')) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await removeAdminPaymentQr()
      setSettings(result)
      setUpiEnabled(false)
      setNotice('QR image removed. UPI is disabled.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The QR image could not be removed.')
    } finally { setSaving(false) }
  }

  return <main className="admin-page">
    <header className="admin-topbar">
      <Link className="admin-brand" href="/">Shriya&apos;s <span>Home Bakery</span></Link>
      <AdminNavigation active="payments" />
      <div className="admin-topbar-actions"><span>{session?.user.email}</span><button type="button" className="admin-button admin-button-quiet" onClick={() => void signOut()}>Sign out</button></div>
    </header>
    <section className="admin-content payment-settings-content">
      <div className="admin-page-heading"><div><p className="admin-eyebrow">ADMIN DASHBOARD</p><h1>Payment settings</h1><p className="admin-muted">Configure UPI instructions for customers. UPI stays off until both details are ready.</p></div></div>
      {error && <div className="admin-alert" role="alert">{error}<button type="button" onClick={() => void reload()}>Reload</button></div>}
      {notice && <div className="payment-settings-notice" role="status">{notice}</div>}
      {loading ? <div className="admin-state" role="status"><span className="admin-spinner"/>Loading payment settings…</div> : settings && <div className="payment-settings-grid">
        <form className="admin-form payment-settings-card" onSubmit={save} aria-busy={saving}>
          <h2>UPI payment</h2>
          <label>UPI ID<input value={upiId} onChange={event => setUpiId(event.target.value)} maxLength={128} autoComplete="off" placeholder="name@bank" /></label>
          <label className="payment-settings-toggle"><input type="checkbox" checked={upiEnabled} onChange={event => setUpiEnabled(event.target.checked)} disabled={saving || !upiId.trim() || !settings.qr_image_path} /> Enable UPI at checkout</label>
          <p className="admin-muted">Customers see this UPI ID and QR image and pay outside the website. Payment remains pending until you verify it in Orders.</p>
          <button className="admin-button admin-button-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save payment settings'}</button>
        </form>
        <section className="payment-settings-card">
          <h2>Payment QR image</h2>
          {settings.qr_image_url ? <Image className="payment-qr-preview" src={settings.qr_image_url} alt="Configured UPI payment QR code" width={240} height={240} unoptimized /> : <p className="admin-muted">No QR image is configured. Upload the verified bakery payment QR before enabling UPI.</p>}
          <label className="admin-button payment-upload-button">{settings.qr_image_path ? 'Replace QR image' : 'Upload QR image'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={saving} onChange={event => { void upload(event.target.files?.[0]); event.currentTarget.value = '' }} /></label>
          <small>JPEG, PNG, or WebP · up to 5 MB</small>
          {settings.qr_image_path && <button className="admin-button admin-button-quiet" type="button" onClick={() => void removeQr()} disabled={saving}>Remove QR image</button>}
        </section>
        <p className="payment-settings-footnote">UPI is currently <strong>{settings.upi_enabled ? 'enabled' : 'disabled'}</strong>. Only enable it after confirming that the displayed UPI ID and uploaded QR belong to the bakery.</p>
      </div>}
    </section>
  </main>
}
