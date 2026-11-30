'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import {
  AdminApiError,
  fetchAdminOrderDetails,
  fetchAdminOrders,
  updateAdminOrder,
  verifyAdminAccess,
  type AdminOrderDetail,
  type AdminOrderItem,
  type AdminOrderSummary,
  type OrderStatus,
  type PaymentStatus,
} from '@/lib/admin-api'
import { useAdminAuth } from '@/components/admin/admin-auth-provider'
import { AdminNavigation } from '@/components/admin/admin-navigation'

const PAGE_SIZE = 20
const ORDER_STATUSES: OrderStatus[] = ['new', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'completed', 'cancelled']
const PAYMENT_STATUSES: PaymentStatus[] = ['pending', 'paid', 'failed', 'refunded']

type Notice = { kind: 'success' | 'error'; message: string }
type Overview = { total: number; new: number; inProgress: number; completed: number }

function labelStatus(value: string) {
  return value.replaceAll('_', ' ')
}

function formatDate(value: string | null, withTime = false) {
  if (!value) return '—'
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+05:30`) : new Date(value)
  if (!Number.isFinite(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', withTime
    ? { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }
    : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(date)
}

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value)
  } catch {
    return `${currency} ${value.toLocaleString('en-IN')}`
  }
}

function allowedOrderTransitions(order: AdminOrderDetail): OrderStatus[] {
  switch (order.order_status) {
    case 'new': return ['accepted', 'cancelled']
    case 'accepted': return ['preparing', 'cancelled']
    case 'preparing': return ['ready', 'cancelled']
    case 'ready': return order.fulfilment === 'home_delivery' ? ['out_for_delivery', 'cancelled'] : ['completed', 'cancelled']
    case 'out_for_delivery': return ['completed']
    default: return []
  }
}

function allowedPaymentTransitions(status: PaymentStatus): PaymentStatus[] {
  switch (status) {
    case 'pending': return ['paid', 'failed']
    case 'failed': return ['pending', 'paid']
    case 'paid': return ['refunded']
    default: return []
  }
}

function OrderStatusPill({ status, payment = false }: { status: string; payment?: boolean }) {
  return <span className={`orders-status ${payment ? 'orders-payment' : ''} orders-${status}`}>{labelStatus(status)}</span>
}

function AccessState({ state, message, onRetry }: { state: 'checking' | 'denied' | 'unavailable'; message: string; onRetry: () => void }) {
  return <main className="admin-content"><section className="orders-access-state">
    {state === 'checking' ? <><span className="admin-spinner"/><h1>Verifying admin access…</h1></> : <><h1>{state === 'denied' ? 'Access restricted' : 'Orders are unavailable'}</h1><p>{message}</p>{state === 'unavailable' && <button className="admin-button admin-button-primary" type="button" onClick={onRetry}>Try again</button>}</>}
  </section></main>
}

export default function OrdersDashboard() {
  const { session, signOut } = useAdminAuth()
  const [access, setAccess] = useState<'checking' | 'authorized' | 'denied' | 'unavailable'>('checking')
  const [accessMessage, setAccessMessage] = useState('')
  const [accessRetry, setAccessRetry] = useState(0)
  const [orders, setOrders] = useState<AdminOrderSummary[]>([])
  const [pagination, setPagination] = useState({ limit: PAGE_SIZE, offset: 0, total: 0 })
  const [orderFilter, setOrderFilter] = useState<OrderStatus | ''>('')
  const [paymentFilter, setPaymentFilter] = useState<PaymentStatus | ''>('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [overview, setOverview] = useState<Overview | null>(null)
  const [overviewError, setOverviewError] = useState(false)
  const [overviewRetry, setOverviewRetry] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderDetail | null>(null)
  const [items, setItems] = useState<AdminOrderItem[]>([])
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [detailRetry, setDetailRetry] = useState(0)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)

  useEffect(() => {
    let active = true
    setAccess('checking')
    verifyAdminAccess().then(() => {
      if (active) setAccess('authorized')
    }).catch(error => {
      if (!active) return
      const forbidden = error instanceof AdminApiError && error.status === 403
      setAccess(forbidden ? 'denied' : 'unavailable')
      setAccessMessage(forbidden ? 'This account is not on the admin allowlist.' : 'Admin access could not be verified. Check your connection and try again.')
    })
    return () => { active = false }
  }, [session?.access_token, accessRetry])

  useEffect(() => {
    if (access !== 'authorized') return
    let active = true
    setLoading(true)
    setListError('')
    fetchAdminOrders({
      limit: PAGE_SIZE,
      offset: pagination.offset,
      ...(orderFilter ? { orderStatus: orderFilter } : {}),
      ...(paymentFilter ? { paymentStatus: paymentFilter } : {}),
    }).then(result => {
      if (!active) return
      setOrders(result.orders)
      setPagination(result.pagination)
    }).catch(error => {
      if (!active) return
      setOrders([])
      setListError(error instanceof Error ? error.message : 'Orders could not be loaded. Please try again.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [access, pagination.offset, orderFilter, paymentFilter, refreshKey])

  useEffect(() => {
    if (access !== 'authorized') return
    let active = true
    setOverviewError(false)
    Promise.all([
      fetchAdminOrders({ limit: 1, offset: 0 }),
      fetchAdminOrders({ limit: 1, offset: 0, orderStatus: 'new' }),
      fetchAdminOrders({ limit: 1, offset: 0, orderStatus: 'completed' }),
      fetchAdminOrders({ limit: 1, offset: 0, orderStatus: 'cancelled' }),
    ]).then(([all, fresh, completed, cancelled]) => {
      if (!active) return
      setOverview({
        total: all.pagination.total,
        new: fresh.pagination.total,
        completed: completed.pagination.total,
        inProgress: Math.max(0, all.pagination.total - fresh.pagination.total - completed.pagination.total - cancelled.pagination.total),
      })
    }).catch(() => {
      if (active) setOverviewError(true)
    })
    return () => { active = false }
  }, [access, session?.access_token, overviewRetry, refreshKey])

  useEffect(() => {
    if (!selectedId) return
    let active = true
    setDetailLoading(true)
    setDetailError('')
    setNotice(null)
    fetchAdminOrderDetails(selectedId).then(result => {
      if (!active) return
      setSelectedOrder(result.order)
      setItems(result.items)
    }).catch(error => {
      if (!active) return
      setSelectedOrder(null)
      setItems([])
      setDetailError(error instanceof Error ? error.message : 'Order details could not be loaded.')
    }).finally(() => {
      if (active) setDetailLoading(false)
    })
    return () => { active = false }
  }, [selectedId, detailRetry, session?.access_token])

  const visibleOrders = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    if (!term) return orders
    return orders.filter(order => order.order_number.toLocaleLowerCase().includes(term) || order.id.toLocaleLowerCase().includes(term) || order.customer_name.toLocaleLowerCase().includes(term))
  }, [orders, search])

  async function refreshDetails(orderId: string) {
    const result = await fetchAdminOrderDetails(orderId)
    setSelectedOrder(result.order)
    setItems(result.items)
  }

  async function updateStatus(action: 'order_status' | 'payment_status', value: OrderStatus | PaymentStatus) {
    const order = selectedOrder
    if (!order || saving) return
    if (action === 'order_status' && value === 'cancelled' && !window.confirm(`Cancel order ${order.order_number}?`)) return
    if (action === 'payment_status' && value === 'refunded' && !window.confirm(`Mark payment for ${order.order_number} as refunded?`)) return

    setSaving(true)
    setNotice(null)
    const request = action === 'order_status'
      ? { order_id: order.id, expected_updated_at: order.updated_at, action, value: value as OrderStatus }
      : { order_id: order.id, expected_updated_at: order.updated_at, action, value: value as PaymentStatus }
    try {
      await updateAdminOrder(request)
      setNotice({ kind: 'success', message: 'Order updated successfully.' })
      setRefreshKey(key => key + 1)
      try {
        await refreshDetails(order.id)
      } catch {
        setNotice({ kind: 'error', message: 'The update was saved, but order details could not be refreshed. Close and reopen the order to reload it.' })
      }
    } catch (error) {
      if (error instanceof AdminApiError && error.status === 409) {
        setNotice({ kind: 'error', message: error.code === 'invalid_transition' ? 'That status transition is no longer valid. The latest order details are being loaded.' : 'This order changed after you opened it. The latest details are being loaded.' })
        setRefreshKey(key => key + 1)
        try {
          await refreshDetails(order.id)
        } catch {
          setNotice({ kind: 'error', message: 'This order changed and its latest details could not be loaded. Close and reopen it before trying again.' })
        }
      } else {
        setNotice({ kind: 'error', message: error instanceof Error ? error.message : 'The order could not be updated. Please try again.' })
      }
    } finally {
      setSaving(false)
    }
  }

  const page = Math.floor(pagination.offset / PAGE_SIZE) + 1
  const pages = Math.max(1, Math.ceil(pagination.total / PAGE_SIZE))

  return <main className="admin-page">
    <header className="admin-topbar">
      <Link className="admin-brand" href="/">Shriya&apos;s <span>Home Bakery</span></Link>
      <AdminNavigation active="orders" />
      <div className="admin-topbar-actions"><span>{session?.user.email}</span><button type="button" className="admin-button admin-button-quiet" onClick={() => void signOut()}>Sign out</button></div>
    </header>
    {access !== 'authorized' ? <AccessState state={access} message={accessMessage} onRetry={() => setAccessRetry(value => value + 1)} /> : <section className="admin-content orders-content">
      <div className="admin-page-heading"><div><p className="admin-eyebrow">ADMIN DASHBOARD</p><h1>Orders</h1><p className="admin-muted">Manage customer orders and payment status.</p></div><span className="admin-count">{pagination.total} {pagination.total === 1 ? 'order' : 'orders'}</span></div>
      <div className="orders-overview">
        {[['Total Orders', overview?.total], ['New Orders', overview?.new], ['In Progress', overview?.inProgress], ['Completed', overview?.completed]].map(([label, count]) => <article className="orders-metric" key={label}><span>{label}</span><strong>{typeof count === 'number' ? count.toLocaleString('en-IN') : '—'}</strong></article>)}
      </div>
      {overviewError && <div className="orders-inline-error" role="alert">Order summary counts could not be loaded. <button type="button" onClick={() => setOverviewRetry(value => value + 1)}>Retry counts</button></div>}
      <section className="orders-panel" aria-label="Orders list">
        <div className="orders-panel-heading"><div><h2>Customer orders</h2><p>{loading ? 'Loading orders…' : `${pagination.total.toLocaleString('en-IN')} orders`}</p></div><button className="admin-button admin-button-quiet" type="button" onClick={() => setRefreshKey(value => value + 1)} disabled={loading}>Refresh</button></div>
        <div className="orders-toolbar">
          <label>Search loaded orders<input type="search" placeholder="Customer, order number, or ID" value={search} onChange={event => setSearch(event.target.value)} /><small>Search covers the current page.</small></label>
          <label>Order status<select value={orderFilter} onChange={event => { setOrderFilter(event.target.value as OrderStatus | ''); setPagination(value => ({ ...value, offset: 0 })) }}><option value="">All statuses</option>{ORDER_STATUSES.map(status => <option value={status} key={status}>{labelStatus(status)}</option>)}</select></label>
          <label>Payment status<select value={paymentFilter} onChange={event => { setPaymentFilter(event.target.value as PaymentStatus | ''); setPagination(value => ({ ...value, offset: 0 })) }}><option value="">All payments</option>{PAYMENT_STATUSES.map(status => <option value={status} key={status}>{labelStatus(status)}</option>)}</select></label>
        </div>
        {listError && <div className="admin-alert" role="alert"><span>{listError}</span><button type="button" onClick={() => setRefreshKey(value => value + 1)}>Try again</button></div>}
        {loading ? <div className="admin-state" role="status"><span className="admin-spinner"/>Loading orders…</div>
          : listError ? null
          : visibleOrders.length === 0 ? <div className="admin-state"><span className="admin-empty-mark">♡</span><h2>{search ? 'No matching orders on this page' : 'No orders found'}</h2><p>{search ? 'Try another search term or check a different page.' : 'New customer orders will appear here.'}</p></div>
          : <div className="orders-list">{visibleOrders.map(order => <button className="orders-row" type="button" key={order.id} onClick={() => setSelectedId(order.id)}>
            <span className="orders-row-primary"><strong>{order.order_number}</strong><small>{order.customer_name}</small></span>
            <span className="orders-row-date"><small>Order date</small>{formatDate(order.created_at)}</span>
            <span className="orders-row-date"><small>Needed by</small>{formatDate(order.needed_by)}</span>
            <span className="orders-row-total"><small>Total</small><strong>{formatMoney(order.total, order.currency)}</strong></span>
            <span><small className="orders-mobile-label">Payment</small><OrderStatusPill status={order.payment_status} payment /></span>
            <span><small className="orders-mobile-label">Order status</small><OrderStatusPill status={order.order_status} /></span>
            <span className="orders-row-arrow" aria-hidden="true">→</span>
          </button>)}</div>}
        {!loading && !listError && pagination.total > 0 && <nav className="orders-pagination" aria-label="Order pages"><span>Page {page} of {pages}</span><div><button className="admin-button admin-button-quiet" type="button" onClick={() => setPagination(value => ({ ...value, offset: Math.max(0, value.offset - PAGE_SIZE) }))} disabled={pagination.offset === 0}>Previous</button><button className="admin-button admin-button-quiet" type="button" onClick={() => setPagination(value => ({ ...value, offset: value.offset + PAGE_SIZE }))} disabled={pagination.offset + PAGE_SIZE >= pagination.total}>Next</button></div></nav>}
      </section>
    </section>}

    {selectedId && <div className="orders-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setSelectedId(null) }}>
      <section className="orders-drawer" role="dialog" aria-modal="true" aria-labelledby="orders-detail-title">
        <header className="orders-drawer-heading"><div><p className="admin-eyebrow">ORDER DETAILS</p><h2 id="orders-detail-title">{selectedOrder?.order_number ?? 'Order details'}</h2></div><button className="admin-button admin-button-quiet" type="button" onClick={() => setSelectedId(null)} disabled={saving} aria-label="Close order details">Close</button></header>
        {detailLoading && <div className="admin-state" role="status"><span className="admin-spinner"/>Loading order details…</div>}
        {!detailLoading && detailError && <div className="orders-drawer-error" role="alert"><p>{detailError}</p><button className="admin-button admin-button-quiet" type="button" onClick={() => setDetailRetry(value => value + 1)}>Try again</button></div>}
        {!detailLoading && selectedOrder && <div className="orders-detail-body">
          <div className="orders-detail-badges"><OrderStatusPill status={selectedOrder.order_status}/><OrderStatusPill status={selectedOrder.payment_status} payment/></div>
          {notice && <div className={`orders-notice orders-notice-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.message}</div>}
          <section className="orders-detail-card"><h3>Customer</h3><dl><div><dt>Name</dt><dd>{selectedOrder.customer_name}</dd></div><div><dt>Phone</dt><dd>{selectedOrder.customer_phone ? <a href={`tel:${selectedOrder.customer_phone}`}>{selectedOrder.customer_phone}</a> : '—'}</dd></div><div><dt>Order ID</dt><dd className="orders-break">{selectedOrder.id}</dd></div></dl></section>
          <section className="orders-detail-card"><h3>Fulfilment &amp; payment</h3><dl><div><dt>Fulfilment</dt><dd>{selectedOrder.fulfilment === 'home_delivery' ? 'Home delivery' : 'Self pickup'}</dd></div><div><dt>Needed by</dt><dd>{formatDate(selectedOrder.needed_by)}</dd></div>{selectedOrder.delivery_address && <div className="orders-detail-wide"><dt>Delivery address</dt><dd>{selectedOrder.delivery_address}</dd></div>}<div><dt>Payment method</dt><dd>{labelStatus(selectedOrder.payment_method)}</dd></div><div><dt>Payment status</dt><dd><OrderStatusPill status={selectedOrder.payment_status} payment/></dd></div></dl></section>
          <section className="orders-detail-card"><h3>Items</h3>{items.length === 0 ? <p className="orders-no-items">No item details are available.</p> : <div className="orders-item-list">{items.map((item, index) => <div className="orders-item" key={`${item.product_slug ?? item.product_id ?? item.product_name}-${index}`}><div><strong>{item.product_name}</strong><small>{item.quantity} × {formatMoney(item.unit_price, selectedOrder.currency)}{item.unit_label ? ` / ${item.unit_label}` : ''}</small></div><b>{formatMoney(item.line_total, selectedOrder.currency)}</b></div>)}</div>}</section>
          {selectedOrder.customer_notes && <section className="orders-detail-card"><h3>Customer notes</h3><p className="orders-customer-notes">{selectedOrder.customer_notes}</p></section>}
          <section className="orders-total-card"><div><span>Subtotal</span><strong>{formatMoney(selectedOrder.subtotal, selectedOrder.currency)}</strong></div><div><span>Delivery charge</span><strong>{formatMoney(selectedOrder.delivery_fee, selectedOrder.currency)}</strong></div><div className="orders-grand-total"><span>Total</span><strong>{formatMoney(selectedOrder.total, selectedOrder.currency)}</strong></div></section>
          <section className="orders-detail-card orders-management-card"><h3>Order status</h3><p>Current: <OrderStatusPill status={selectedOrder.order_status}/></p><label>Move to<select value="" disabled={saving || allowedOrderTransitions(selectedOrder).length === 0} onChange={event => { const value = event.target.value as OrderStatus; if (value) void updateStatus('order_status', value) }}><option value="">{allowedOrderTransitions(selectedOrder).length ? 'Choose next status' : 'No further status changes'}</option>{allowedOrderTransitions(selectedOrder).map(value => <option value={value} key={value}>{labelStatus(value)}</option>)}</select></label></section>
          <section className="orders-detail-card orders-management-card"><h3>Payment status</h3><p>Current: <OrderStatusPill status={selectedOrder.payment_status} payment/></p><label>Update to<select value="" disabled={saving || allowedPaymentTransitions(selectedOrder.payment_status).length === 0} onChange={event => { const value = event.target.value as PaymentStatus; if (value) void updateStatus('payment_status', value) }}><option value="">{allowedPaymentTransitions(selectedOrder.payment_status).length ? 'Choose next status' : 'No further payment changes'}</option>{allowedPaymentTransitions(selectedOrder.payment_status).map(value => <option value={value} key={value}>{labelStatus(value)}</option>)}</select></label></section>
          {saving && <p className="orders-saving" role="status">Saving order update…</p>}
          <p className="orders-updated-at">Last updated {formatDate(selectedOrder.updated_at, true)}</p>
        </div>}
      </section>
    </div>}
  </main>
}
