'use client'

import Image from 'next/image'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { TurnstileChallenge } from '@/components/turnstile-challenge'
import { ArrowDown, ArrowLeft, ArrowRight, Bike, CalendarDays, Check, ChevronDown, Heart, Instagram, MapPin, Menu as MenuIcon, MessageCircle, Minus, Phone, Plus, Search, ShoppingBag, Sparkles, X } from 'lucide-react'
import { bakery, siteContentDefaults } from '@/lib/config'
import { categories, type Product } from '@/lib/products'
import { createCustomerOrder, createCustomCakeInquiry, fetchPublicCatalog, fetchPublicSiteContent, mergePublicSiteContent, toStorefrontProduct } from '@/lib/supabase/public-api'
import type { CreateCustomCakeInquiryInput, CreateOrderInput } from '@/lib/supabase/public-api'

type CartLine = { product: Product; quantity: number; option?: string; unitPrice: number }
type View = 'home' | 'menu' | 'checkout' | 'confirmation'
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`
const dateAfterDays = (days:number) => { const date = new Date(); date.setDate(date.getDate()+days); return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}` }
const safeHttpsUrl = (value:string, fallback='') => { try { const url=new URL(value); return url.protocol==='https:'?url.toString():fallback } catch { return fallback } }
const phoneHref = (value:string) => `tel:${value.replace(/[^\d+]/g,'')}`

export default function Home() {
  const [view, setView] = useState<View>('home')
  const [cart, setCart] = useState<CartLine[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [activeCategory, setActiveCategory] = useState('All treats')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('featured')
  const [detail, setDetail] = useState<Product | null>(null)
  const [detailQty, setDetailQty] = useState(1)
  const [selectedOption, setSelectedOption] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [customOpen, setCustomOpen] = useState(false)
  const [order, setOrder] = useState<{id:string; name:string; phone:string; date?:string; fulfilment?:string; notes?:string; items:{product_name:string;quantity:number;unit_price:number;line_total:number}[]; subtotal:number} | null>(null)
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false)
  const [checkoutFulfilment, setCheckoutFulfilment] = useState<'home_delivery'|'self_pickup'>('home_delivery')
  const [orderError, setOrderError] = useState('')
  const [orderKeyConflict, setOrderKeyConflict] = useState(false)
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileResetVersion, setTurnstileResetVersion] = useState(0)
  const orderSubmittingRef = useRef(false)
  const orderSubmissionKeyRef = useRef<string | null>(null)
  const handleTurnstileToken = useCallback((token: string) => setTurnstileToken(token), [])
  const [products, setProducts] = useState<Product[]>([])
  const [catalogStatus, setCatalogStatus] = useState<'loading'|'ready'|'error'>('loading')
  const [catalogError, setCatalogError] = useState('')
  const [websiteContent, setWebsiteContent] = useState(() => mergePublicSiteContent([]))
  const [contentStatus, setContentStatus] = useState<'loading'|'ready'|'error'>('loading')
  const [cartLoaded, setCartLoaded] = useState(false)
  const heroArtRef = useRef<HTMLDivElement>(null)

  const loadCatalog = useCallback(async () => {
    setCatalogStatus('loading'); setCatalogError('')
    try { setProducts((await fetchPublicCatalog()).map(toStorefrontProduct)); setCatalogStatus('ready') }
    catch { setCatalogError('The menu could not be loaded. Please try again.'); setCatalogStatus('error') }
  }, [])
  const loadWebsiteContent = useCallback(async () => {
    setContentStatus('loading')
    try { setWebsiteContent(mergePublicSiteContent(await fetchPublicSiteContent())); setContentStatus('ready') }
    catch { setContentStatus('error') }
  }, [])
  useEffect(() => { void loadCatalog(); void loadWebsiteContent() }, [loadCatalog, loadWebsiteContent])
  useEffect(() => { try { localStorage.removeItem('shb-pending-order') } catch { /* Remove any legacy customer-derived fingerprint when available. */ } }, [])
  useEffect(() => { try { const saved = localStorage.getItem('shriya-cart'); if (saved) { const lines = JSON.parse(saved) as CartLine[]; setCart(Array.isArray(lines) ? lines.filter(line => line?.product && typeof line.product.id === 'string' && Number.isFinite(line.quantity)) : []) } } catch { /* ignore stale local data */ } finally { setCartLoaded(true) } }, [])
  useEffect(() => { if (cartLoaded) { try { localStorage.setItem('shriya-cart', JSON.stringify(cart)) } catch { /* storage can be unavailable */ } } }, [cart, cartLoaded])
  useEffect(() => { if (catalogStatus === 'ready') setCart(prev => prev.filter(line => products.some(product => product.id === line.product.id))) }, [catalogStatus, products])
  useEffect(() => {
    const targets = document.querySelectorAll<HTMLElement>('main section, .menu-row, .menu-title, .menu-toolbar, .checkout-layout, .confirmation-card, footer')
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { targets.forEach(el => el.classList.add('is-visible')); return }
    targets.forEach((el, index) => { el.classList.add('reveal-item'); if (el.classList.contains('menu-row')) el.style.setProperty('--stagger', `${Array.from(el.parentElement?.children || []).indexOf(el) * 85}ms`) })
    const observer = new IntersectionObserver(entries => entries.forEach(entry => { if(entry.isIntersecting) entry.target.classList.add('is-visible','in-view'); else entry.target.classList.remove('in-view') }), {threshold:.12,rootMargin:'0px 0px -35px 0px'})
    targets.forEach(el => observer.observe(el))
    return () => observer.disconnect()
  }, [view, activeCategory, search])
  const itemCount = cart.reduce((n, item) => n + item.quantity, 0)
  const subtotal = cart.reduce((n, item) => n + item.unitPrice * item.quantity, 0)
  const businessContent = websiteContent.bakery
  const bakeryInfo = { ...bakery, ...businessContent, whatsapp:safeHttpsUrl(businessContent.whatsapp,bakery.whatsapp), instagram:safeHttpsUrl(businessContent.instagram,bakery.instagram) }
  const announcementText = websiteContent.announcement
  const heroContent = websiteContent.hero
  const signatureContent = websiteContent.signature
  const menuContent = websiteContent.menu
  const customCakeContent = websiteContent.customCake
  const aboutContent = websiteContent.about
  const orderInfoContent = websiteContent.orderInfo
  const footerContent = websiteContent.footer
  const signatureProduct = products.find(product => product.badge?.toUpperCase() === 'SIGNATURE')
  const whatsappOrderUrl = `${bakeryInfo.whatsapp}?text=${encodeURIComponent(`Hello! I would like to place an order:\n${cart.map(line=>`${line.quantity} × ${line.product.name} — ${inr(line.unitPrice*line.quantity)}`).join('\n') || 'Please share the menu with me.'}\nEstimated subtotal: ${inr(subtotal)}\nDelivery charges, if applicable, will be confirmed by the bakery.`)}`
  const shownProducts = useMemo(() => {
    let list = products.filter(p => (activeCategory === 'All treats' || p.category === activeCategory) && `${p.name} ${p.description} ${p.category}`.toLowerCase().includes(search.toLowerCase()))
    if (sort === 'low') list = [...list].sort((a,b)=>a.price-b.price)
    if (sort === 'high') list = [...list].sort((a,b)=>b.price-a.price)
    return list
  }, [activeCategory, search, sort, products])

  const add = (product: Product, quantity=1, option?:string, unitPrice=product.price) => {
    const key = `${product.id}-${option || 'standard'}`
    setCart(prev => { const found = prev.find(line => `${line.product.id}-${line.option || 'standard'}` === key); return found ? prev.map(line => `${line.product.id}-${line.option || 'standard'}` === key ? {...line, quantity:line.quantity+quantity} : line) : [...prev, {product, quantity, option, unitPrice}] })
    setDetail(null); setCartOpen(true)
  }
  const changeQty = (key:string, delta:number) => setCart(prev => prev.map(line => `${line.product.id}-${line.option || 'standard'}`===key ? {...line, quantity:line.quantity+delta} : line).filter(line=>line.quantity>0))
  const openProduct = (product:Product) => {setDetail(product); setDetailQty(1); setSelectedOption(product.sizes?.[0]?.label || '')}
  const browse = (category='All treats') => { setActiveCategory(category); setView('menu'); setMobileNav(false); window.scrollTo({top:0,behavior:'smooth'}) }
  const scrollHomeSection = (id:string) => { setView('home'); setMobileNav(false); setTimeout(()=>document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'}),60) }
  const toHome = () => {setView('home'); setMobileNav(false); window.scrollTo({top:0,behavior:'smooth'})}
  const startSeparateOrder = () => {
    if (!window.confirm('The earlier submission may already have been saved. Check with the bakery before starting a separate order. Continue?')) return
    const newKey = crypto.randomUUID()
    orderSubmissionKeyRef.current = newKey
    try { localStorage.setItem('shb-pending-order-key', newKey) } catch { /* Keep the new key in memory if local storage is unavailable. */ }
    setOrderKeyConflict(false)
    setOrderError('')
  }
  const finishOrder = async (event:FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (orderSubmittingRef.current) return
    if (cart.length === 0) { setOrderError('Your bag is empty. Add a treat before placing your order.'); return }
    if (!turnstileToken) { setOrderError('Please complete the secure verification before placing your order.'); return }
    const form = event.currentTarget
    const data = new FormData(form)
    const currentCart = cart.map(line => ({ ...line, product: { ...line.product } }))
    const mergedItems = new Map<string, number>()
    for (const line of currentCart) mergedItems.set(line.product.id, (mergedItems.get(line.product.id) ?? 0) + line.quantity)
    orderSubmittingRef.current = true
    setIsSubmittingOrder(true)
    setOrderError('')
    try {
      const fulfilmentValue = String(data.get('fulfilment') ?? '')
      const fulfilment = fulfilmentValue === 'self_pickup' ? 'self_pickup' : 'home_delivery'
      const orderInput: Omit<CreateOrderInput, 'submission_key'> = {
        customer_name: String(data.get('name') ?? ''),
        customer_phone: String(data.get('phone') ?? ''),
        fulfilment,
        delivery_address: fulfilment === 'home_delivery' ? String(data.get('address') ?? '') : null,
        needed_by: String(data.get('date') ?? ''),
        customer_notes: String(data.get('notes') ?? '') || null,
        payment_method: String(data.get('payment') ?? 'upi') === 'pickup' ? 'pickup' : 'upi',
        turnstile_token: turnstileToken,
        items: Array.from(mergedItems, ([slug, quantity]) => ({ slug, quantity })),
      }
      let submissionKey = orderSubmissionKeyRef.current
      if (!submissionKey) {
        try {
          const saved = localStorage.getItem('shb-pending-order-key')
          if (saved && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved)) submissionKey = saved
        } catch { /* Use an in-memory key if local storage is unavailable. */ }
      }
      submissionKey ??= crypto.randomUUID()
      orderSubmissionKeyRef.current = submissionKey
      try { localStorage.setItem('shb-pending-order-key', submissionKey) } catch { /* The server still deduplicates retries during this page session. */ }
      const result = await createCustomerOrder({ ...orderInput, submission_key: submissionKey })
      setOrder({ id: result.order_number, name: String(data.get('name') ?? '').trim(), phone: String(data.get('phone') ?? '').trim(), date: String(data.get('date') ?? ''), fulfilment: fulfilment === 'home_delivery' ? 'Home delivery' : 'Self pickup', notes: String(data.get('notes') ?? '').trim(), items: result.items, subtotal: result.subtotal })
      orderSubmissionKeyRef.current = null
      try { localStorage.setItem('shb-pending-order-key', crypto.randomUUID()) } catch { /* Ignore unavailable local storage. */ }
      const submittedQuantities = new Map(currentCart.map(line => [`${line.product.id}-${line.option || 'standard'}`, line.quantity]))
      setCart(previous => previous.flatMap(line => {
        const key = `${line.product.id}-${line.option || 'standard'}`
        const remaining = line.quantity - (submittedQuantities.get(key) ?? 0)
        return remaining > 0 ? [{ ...line, quantity: remaining }] : []
      }))
      setView('confirmation')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
      setOrderError(error instanceof Error ? error.message : 'We could not place your order right now. Your bag is still saved; please try again.')
      if (code === 'idempotency_conflict') setOrderKeyConflict(true)
      if (code === 'product_unavailable') void loadCatalog()
    } finally {
      setTurnstileToken('')
      setTurnstileResetVersion(version => version + 1)
      orderSubmittingRef.current = false
      setIsSubmittingOrder(false)
    }
  }

  return <>
    <div className="announcement" aria-live="polite" aria-busy={contentStatus==='loading'}>{contentStatus==='error'?<>Some bakery details may be out of date. <button className="content-retry" onClick={()=>void loadWebsiteContent()}>Retry</button></>:<>{announcementText} <span>♡</span></>}</div>
    <header className="site-header">
      <button className="mobile-toggle icon-button" aria-label="Toggle navigation" onClick={()=>setMobileNav(!mobileNav)}>{mobileNav?<X/>:<MenuIcon/>}</button>
      <button className="wordmark" onClick={toHome}><span className="brand-symbol"><span>S</span><i/></span><span className="wordmark-copy"><span className="wordmark-name">{bakeryInfo.name.split(' ')[0]}</span><span className="wordmark-sub">HOME BAKERY</span></span></button>
      <nav className={mobileNav?'nav-links nav-open':'nav-links'} aria-label="Main navigation">
        <button onClick={toHome}>Home</button><button onClick={()=>scrollHomeSection('home-menu')}>Menu</button><button onClick={()=>scrollHomeSection('signature')}>Signature</button><button onClick={()=>scrollHomeSection('why-us')}>Why us</button><button onClick={()=>scrollHomeSection('contact-order')}>Contact</button>
      </nav>
      <div className="header-actions"><button className="icon-button search-trigger" aria-label="Search menu" onClick={()=>{browse();setTimeout(()=>document.getElementById('menu-search')?.focus(),100)}}><Search size={19}/></button><button className="icon-button cart-trigger" aria-label={`Open cart, ${itemCount} items`} onClick={()=>setCartOpen(true)}><ShoppingBag size={20}/>{itemCount>0&&<span className="cart-count">{itemCount}</span>}</button><button className="header-order" onClick={()=>scrollHomeSection('contact-order')}>Order now <ArrowRight size={13}/></button></div>
    </header>

    {view==='home'&&<>
      <main>
        <section className="hero">
          <div className="hero-copy"><span className="eyebrow"><i/> {heroContent.eyebrow}</span><h1>{heroContent.titleFirst}<br/><em>{heroContent.titleSecond}</em></h1><p>{heroContent.description}</p><div className="hero-badges"><span className="veg-badge">✳ &nbsp;{heroContent.vegBadge}</span><span className="preorder-badge"><span/> {heroContent.preorderBadge}</span></div><div className="hero-buttons"><a className="button button-gold" href={bakeryInfo.whatsapp} target="_blank" rel="noreferrer"><MessageCircle size={15}/> {heroContent.whatsappLabel}</a><button className="button button-menu" onClick={()=>scrollHomeSection('home-menu')}>{heroContent.menuLabel} <ArrowDown size={15}/></button></div><div className="hero-note"><span>✳</span> {heroContent.note}</div></div>
          <div className="hero-art" ref={heroArtRef} onPointerMove={event=>{const bounds=event.currentTarget.getBoundingClientRect();event.currentTarget.style.setProperty('--pointer-x',`${((event.clientX-bounds.left)/bounds.width)*100}%`);event.currentTarget.style.setProperty('--pointer-y',`${((event.clientY-bounds.top)/bounds.height)*100}%`)}}><ProductImage src={heroContent.imageUrl} alt={heroContent.imageAlt} fill priority sizes="(max-width: 800px) 100vw, 55vw"/><div className="hero-stamp">FRESHLY<br/>BAKED <span>♡</span></div><div className="hero-caption">Baked with love</div><span className="hero-orbit orbit-one"/><span className="hero-orbit orbit-two"/></div>
          <div className="hero-scroll"><ArrowDown size={15}/> SCROLL TO FEEL THE LOVE</div>
        </section>

        <section className="signature-feature section-wrap" id="signature"><div className="signature-photo"><ProductImage src={signatureProduct?.image || signatureContent.imageUrl} alt={signatureProduct?.imageAlt || signatureContent.imageAlt} fill sizes="(max-width: 700px) 90vw, 45vw"/><span className="signature-seal">{signatureContent.seal}</span></div><div className="signature-copy"><span className="eyebrow">{signatureContent.eyebrow}</span><h2>{signatureProduct? <>{signatureProduct.name.split(' ')[0]}<br/><em>{signatureProduct.name.split(' ').slice(1).join(' ')}</em></>:signatureContent.title}</h2><p>{signatureContent.description}</p>{signatureProduct?<><div className="signature-price"><b>{inr(signatureProduct.price)}</b><span>{signatureProduct.unit}</span></div><button className="button button-gold" onClick={()=>add(signatureProduct)}>{signatureContent.buttonLabel} <Plus size={15}/></button></>:<CatalogState status={catalogStatus} error={catalogError} onRetry={loadCatalog} emptyTitle="Signature bake unavailable" emptyDescription="There are no available signature products right now." showEmpty={catalogStatus==='ready'}/>}</div></section>

        <section className="home-menu section-wrap" id="home-menu"><div className="menu-section-heading"><div><span className="eyebrow"><i/> {menuContent.eyebrow}</span><h2>{menuContent.titleFirst} <em>{menuContent.titleSecond}</em></h2></div><p>{menuContent.preorderNote}</p></div><CatalogState status={catalogStatus} error={catalogError} onRetry={loadCatalog} emptyTitle="No treats are available right now" emptyDescription="Please check back soon." showEmpty={catalogStatus==='ready'&&products.length===0}/>{catalogStatus==='ready'&&products.length>0&&<div className="menu-list">{products.map((product,index)=><MenuItemRow key={product.id} product={product} index={index} onAdd={()=>add(product)} onOpen={()=>openProduct(product)}/>)}</div>}</section>

        <section className="custom-band"><div className="custom-photo"><ProductImage src={customCakeContent.imageUrl} alt={customCakeContent.imageAlt} fill sizes="(max-width: 700px) 100vw, 50vw"/></div><div className="custom-copy"><span className="eyebrow">{customCakeContent.eyebrow}</span><h2>{customCakeContent.titleFirst}<br/>{customCakeContent.titleSecond}</h2><p>{customCakeContent.description}</p><button className="button button-dark" onClick={()=>setCustomOpen(true)}>{customCakeContent.buttonLabel} <ArrowRight size={16}/></button><span className="hand-note">{customCakeContent.note} <span>↗</span></span></div></section>

        <section className="why-us section-wrap" id="why-us"><span className="eyebrow">{aboutContent.eyebrow}</span><h2>{aboutContent.title}</h2><div className="why-grid">{aboutContent.features.map((feature,index)=><article key={feature.title}><span className="why-icon">{index===1?<Sparkles size={18}/>:index===0?'✳':'♡'}</span><h3>{feature.title}</h3><p>{feature.description}</p></article>)}</div></section>

        <ContactOrder cart={cart} itemCount={itemCount} subtotal={subtotal} whatsappOrderUrl={whatsappOrderUrl} minDate={dateAfterDays(2)} onSubmit={finishOrder} onMenu={()=>scrollHomeSection('home-menu')} bakeryInfo={bakeryInfo} orderInfo={orderInfoContent} isSubmitting={isSubmittingOrder} orderError={orderError} orderKeyConflict={orderKeyConflict} startSeparateOrder={startSeparateOrder} turnstileToken={turnstileToken} turnstileResetVersion={turnstileResetVersion} onTurnstileToken={handleTurnstileToken}/>

      </main>
      <Footer onMenu={()=>scrollHomeSection('home-menu')} onCustom={()=>setCustomOpen(true)} bakeryInfo={bakeryInfo} content={footerContent}/>
    </>}

    {view==='menu'&&<main className="menu-page"><div className="menu-title"><span className="eyebrow">{menuContent.eyebrow}</span><h1>{menuContent.titleFirst} <em>{menuContent.titleSecond}</em></h1><p>{menuContent.preorderNote}</p></div><div className="menu-toolbar"><div className="filter-pills">{categories.map(c=><button className={activeCategory===c?'filter-pill selected':'filter-pill'} onClick={()=>setActiveCategory(c)} key={c}>{c}</button>)}</div><div className="menu-controls"><label className="search-field"><Search size={16}/><input id="menu-search" placeholder="Find a favourite..." value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button onClick={()=>setSearch('')} aria-label="Clear search"><X size={14}/></button>}</label><label className="sort-field"><span>Sort:</span><select value={sort} onChange={e=>setSort(e.target.value)}><option value="featured">Featured</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select><ChevronDown size={14}/></label></div></div><div className="results-line">{catalogStatus==='ready'?`${shownProducts.length} menu favourites`:'Menu'} <span>•</span> pure veg, always</div>{catalogStatus!=='ready'||products.length===0?<CatalogState status={catalogStatus} error={catalogError} onRetry={loadCatalog} emptyTitle="No treats are available right now" emptyDescription="Please check back soon." showEmpty={catalogStatus==='ready'&&products.length===0}/>:shownProducts.length?<div className="menu-list">{shownProducts.map((product,index)=><MenuItemRow key={product.id} product={product} index={index} onAdd={()=>add(product)} onOpen={()=>openProduct(product)}/>)}</div>:<div className="empty-results"><span>☹</span><h2>{menuContent.emptyTitle}</h2><p>{menuContent.emptyDescription}</p><button className="button button-dark" onClick={()=>{setSearch('');setActiveCategory('All treats')}}>{menuContent.emptyButton}</button></div>}</main>}

    {view==='checkout'&&<main className="checkout-page">
      <button className="back-link" onClick={()=>setView('menu')}><ArrowLeft size={16}/> Back to the menu</button>
      <div className="checkout-heading"><span className="eyebrow">ONE LAST LITTLE THING</span><h1>Let&apos;s make it yours.</h1><p>Your order will be sent securely to the bakery. Payment is not collected online.</p></div>
      {cart.length===0?<div className="empty-cart-page"><ShoppingBag size={28}/><h2>Your bag is waiting for a treat.</h2><button className="button button-dark" onClick={()=>browse()}>Explore the menu <ArrowRight size={16}/></button></div>:<div className="checkout-layout">
        <form id="checkout-form" className="checkout-form" onSubmit={finishOrder} aria-busy={isSubmittingOrder}>
          <h2>Your details</h2>
          <div className="form-grid">
            <label className="field wide">Full name<input name="name" required maxLength={100} placeholder="Your name"/></label>
            <label className="field">Phone number<input name="phone" type="tel" required maxLength={24} pattern="[+0-9][0-9 ()-]{7,23}" placeholder="+91 80109 45780"/></label>
            <label className="field">Preferred date<input name="date" required type="date" min={dateAfterDays(0)}/></label>
            <fieldset className="field wide"><legend>How would you like your treats?</legend><div className="choice-row">
              <label className="choice"><input type="radio" name="fulfilment" value="home_delivery" checked={checkoutFulfilment==='home_delivery'} onChange={()=>setCheckoutFulfilment('home_delivery')}/> Delivery</label>
              <label className="choice"><input type="radio" name="fulfilment" value="self_pickup" checked={checkoutFulfilment==='self_pickup'} onChange={()=>setCheckoutFulfilment('self_pickup')}/> Pick up</label>
            </div></fieldset>
            <label className="field wide">Delivery address<textarea name="address" rows={2} required={checkoutFulfilment==='home_delivery'} maxLength={500} placeholder="Flat, street, area and PIN code"/></label>
            <label className="field wide">Anything we should know?<textarea name="notes" rows={2} maxLength={1000} placeholder="A little note for the baker (optional)"/></label>
          </div>
          <h2 className="payment-title">Payment preference</h2>
          <div className="payment-options">
            <label className="payment-choice"><input name="payment" type="radio" value="upi" defaultChecked/><span><b>UPI payment</b><small>Payment will be confirmed manually</small></span><span className="payment-tag">PENDING</span></label>
            <label className="payment-choice"><input name="payment" type="radio" value="pickup"/><span><b>Pay at pickup</b><small>Settle when you collect your order</small></span></label>
          </div>
          <TurnstileChallenge onToken={handleTurnstileToken} resetVersion={turnstileResetVersion}/>
          {orderError&&<p className="order-submit-message" role="alert">{orderError}</p>}{orderKeyConflict&&<button className="continue-link" type="button" onClick={startSeparateOrder}>Start a separate order</button>}
          <button className="button button-dark submit-order" type="submit" disabled={isSubmittingOrder||cart.length===0||orderKeyConflict||!turnstileToken}>{isSubmittingOrder?'Placing your order…':'Place order'} <ArrowRight size={16}/></button>
          <p className="preview-disclaimer">Your order is saved with the bakery. Payment status will remain pending until confirmed.</p>
        </form>
        <aside className="order-summary"><h2>In your little bag <span>{itemCount} items</span></h2>{cart.map(line=><div className="summary-item" key={line.product.id+'-'+(line.option||'standard')}><div className="summary-thumb"><ProductImage src={line.product.image} alt="" fill sizes="70px"/></div><span>{line.product.name}{line.option&&<small>{line.option}</small>}<small>Qty {line.quantity}</small></span><b>{inr(line.unitPrice*line.quantity)}</b></div>)}<div className="summary-total"><span>Estimated subtotal</span><b>{inr(subtotal)}</b></div><p>The bakery confirms availability and any delivery fee with you.</p></aside>
      </div>}
    </main>}
    {view==='confirmation'&&order&&<main className="confirmation-page"><div className="confirmation-card">
      <span className="success-icon"><Check size={24}/></span><span className="eyebrow">ORDER RECEIVED</span>
      <h1>Thanks, {order.name.split(' ')[0]}!</h1><p>Your order has been saved with the bakery. We’ll confirm availability and any delivery charges with you.</p>
      <div className="mock-id">ORDER NUMBER <b>{order.id}</b></div>
      <div className="confirmation-items">{order.items.map((line,index)=><div key={`${line.product_name}-${index}`}><span>{line.quantity} × {line.product_name}<small>{inr(line.unit_price)} each</small></span><b>{inr(line.line_total)}</b></div>)}</div>
      <div className="confirmation-total"><span>Order subtotal</span><b>{inr(order.subtotal)}</b></div>
      <p className="customer-recap">Delivery charges, if applicable, will be confirmed separately by the bakery.</p>
      <p className="customer-recap">Payment status: Pending · {order.name} · {order.phone}{order.date&&<> · Needed by {order.date}</>}{order.fulfilment&&<> · {order.fulfilment}</>}</p>
      {order.notes&&<p className="customer-recap">Note: {order.notes}</p>}<button className="button button-dark" onClick={toHome}>Back to the bakery <ArrowRight size={16}/></button>
    </div></main>}
    {cartOpen&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setCartOpen(false)}}><aside className="cart-drawer" aria-label="Shopping cart"><div className="drawer-header"><span><span className="eyebrow">YOUR LITTLE BAG</span><h2>Sweet things inside</h2></span><button className="icon-button" aria-label="Close cart" onClick={()=>setCartOpen(false)}><X/></button></div>{cart.length===0?<div className="drawer-empty"><span>♡</span><h3>A little room for something sweet.</h3><p>Your bag is empty for now. Our favourites are just a click away.</p><button className="button button-dark" onClick={()=>{setCartOpen(false);browse()}}>Explore the menu <ArrowRight size={16}/></button></div>:<><div className="drawer-items">{cart.map(line=>{const key=`${line.product.id}-${line.option||'standard'}`;return <div className="cart-line" key={key}><button className="line-image" onClick={()=>{setCartOpen(false);openProduct(line.product)}}><ProductImage src={line.product.image} alt={line.product.name} fill sizes="90px"/></button><div className="line-info"><button onClick={()=>{setCartOpen(false);openProduct(line.product)}}>{line.product.name}</button>{line.option&&<small>{line.option}</small>}<b>{inr(line.unitPrice*line.quantity)}</b><div className="qty-control"><button aria-label="Decrease quantity" onClick={()=>changeQty(key,-1)}><Minus size={13}/></button><span>{line.quantity}</span><button aria-label="Increase quantity" onClick={()=>changeQty(key,1)}><Plus size={13}/></button></div></div><button className="remove-line" aria-label={`Remove ${line.product.name}`} onClick={()=>changeQty(key,-line.quantity)}><X size={14}/></button></div>})}</div><div className="drawer-footer"><div className="subtotal"><span>Subtotal</span><b>{inr(subtotal)}</b></div><p>Delivery charges, if applicable, will be confirmed by the bakery.</p><button className="button button-dark checkout-button" onClick={()=>{setCartOpen(false);setView('checkout');window.scrollTo({top:0,behavior:'smooth'})}}>Continue to checkout <ArrowRight size={16}/></button><button className="continue-link" onClick={()=>{setCartOpen(false);browse()}}>Continue shopping</button><small>Secure order submission · payment confirmed manually</small></div></>}</aside></div>}

    {detail&&<div className="overlay modal-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setDetail(null)}}><div className="product-modal"><button className="modal-close icon-button" aria-label="Close product details" onClick={()=>setDetail(null)}><X/></button><div className="modal-image"><ProductImage src={detail.image} alt={detail.imageAlt || detail.name} fill sizes="(max-width: 700px) 90vw, 50vw"/></div><div className="modal-info"><span className="eyebrow">{detail.category.toUpperCase()} · MADE WITH LOVE</span><h2>{detail.name}</h2><p>{detail.description}</p>{detail.sizes&&<div className="size-select"><span>Choose your size</span><div>{detail.sizes.map(size=><button className={selectedOption===size.label?'selected-size':''} key={size.label} onClick={()=>setSelectedOption(size.label)}>{size.label}<b>{inr(size.price)}</b></button>)}</div></div>}<div className="modal-purchase"><div className="qty-control"><button aria-label="Decrease quantity" onClick={()=>setDetailQty(Math.max(1,detailQty-1))}><Minus size={14}/></button><span>{detailQty}</span><button aria-label="Increase quantity" onClick={()=>setDetailQty(detailQty+1)}><Plus size={14}/></button></div><button className="button button-dark" onClick={()=>{const size=detail.sizes?.find(s=>s.label===selectedOption);add(detail,detailQty,selectedOption||undefined,size?.price||detail.price)}}>Add to bag · {inr((detail.sizes?.find(s=>s.label===selectedOption)?.price||detail.price)*detailQty)} <ShoppingBag size={16}/></button></div><small className="veg-note">✳ Pure vegetarian · made fresh in small batches</small></div></div></div>}

    {customOpen&&<CustomCakeModal onClose={()=>setCustomOpen(false)}/>}
  </>
}

function CatalogState({status,error,onRetry,emptyTitle,emptyDescription,showEmpty=false}:{status:'loading'|'ready'|'error';error:string;onRetry:()=>void;emptyTitle:string;emptyDescription:string;showEmpty?:boolean}) {
  if (status==='ready'&&!showEmpty) return null
  const loading=status==='loading'
  const title=loading?'Loading the menu':status==='error'?'The menu is unavailable':emptyTitle
  const description=loading?'Fresh bakes are on their way.':status==='error'?error:emptyDescription
  return <div className="empty-results catalog-state" role={status==='error'?'alert':'status'}><span>{loading?'…':status==='error'?'!':'♡'}</span><h2>{title}</h2><p>{description}</p>{status==='error'&&<button className="button button-dark" onClick={onRetry}>Try again</button>}</div>
}

function ProductImage({src,alt,fill,sizes,priority,loading,quality}:{src:string;alt:string;fill:boolean;sizes:string;priority?:boolean;loading?:'lazy'|'eager';quality?:number}) {
  const safeSrc=safeHttpsUrl(src)
  const [failed,setFailed]=useState(!safeSrc)
  useEffect(()=>{setFailed(!safeHttpsUrl(src))},[src])
  if (failed) return <div className="image-fallback" role={alt?'img':undefined} aria-label={alt||undefined}><span>Image unavailable</span></div>
  return <Image src={safeSrc} alt={alt} fill={fill} sizes={sizes} priority={priority} loading={loading} quality={quality} onError={()=>setFailed(true)}/>
}

function MenuItemRow({product,index,onAdd,onOpen}:{product:Product;index:number;onAdd:()=>void;onOpen:()=>void}) { return <article id={product.id==='coconut-cheesecake'?'signature-menu-row':undefined} className={product.badge==='SIGNATURE'?'menu-row menu-row-signature':'menu-row'}><span className="menu-row-number">{String(index+1).padStart(2,'0')}</span><button className="menu-row-main" onClick={onOpen}><span className="menu-row-title">{product.name}{product.badge&&<span className="signature-badge"><i/> {product.badge}</span>}</span><span className="menu-row-description">{product.description}</span></button><span className="menu-hover-photo" aria-hidden="true"><ProductImage src={product.image} alt="" fill sizes="220px" quality={65} loading="lazy"/><span className="menu-photo-label">{product.name}</span></span><span className="menu-row-price"><b>{inr(product.price)}</b><small>{product.unit}</small></span><button className="menu-add" onClick={onAdd} aria-label={`Add ${product.name} to bag`}><Plus size={17}/></button></article> }

function Footer({onMenu,onCustom,bakeryInfo,content}:{onMenu:()=>void;onCustom:()=>void;bakeryInfo:typeof bakery;content:typeof siteContentDefaults.footer}) {return <footer id="contact" className="footer"><div className="footer-main"><div className="footer-brand"><div className="footer-logo">{bakeryInfo.name}<span>HOME BAKERY</span></div><p>{content.description}</p><a className="footer-social" href={bakeryInfo.instagram} target="_blank" rel="noreferrer"><Instagram size={17}/> {content.instagramLabel}</a></div><div className="footer-col"><span>{content.takeALookLabel}</span><button onClick={onMenu}>{content.menuLabel}</button><button onClick={onCustom}>{content.customLabel}</button><a href="#why-us">{content.whyLabel}</a></div><div className="footer-col"><span>{content.sayHelloLabel}</span><a href={phoneHref(bakeryInfo.phone)}>{bakeryInfo.phone}</a><a href={bakeryInfo.whatsapp} target="_blank" rel="noreferrer">WhatsApp us</a><span className="footer-detail">{bakeryInfo.address}</span></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} {bakeryInfo.name}</span><span>{bakeryInfo.tagline} <Heart size={13}/></span><span>{content.closingLine}</span></div></footer>}

function ContactOrder({cart,itemCount,subtotal,whatsappOrderUrl,minDate,onSubmit,onMenu,bakeryInfo,orderInfo,isSubmitting,orderError,orderKeyConflict,startSeparateOrder,turnstileToken,turnstileResetVersion,onTurnstileToken}:{cart:CartLine[];itemCount:number;subtotal:number;whatsappOrderUrl:string;minDate:string;onSubmit:(event:FormEvent<HTMLFormElement>)=>void|Promise<void>;onMenu:()=>void;bakeryInfo:typeof bakery;orderInfo:typeof siteContentDefaults.orderInfo;isSubmitting:boolean;orderError:string;orderKeyConflict:boolean;startSeparateOrder:()=>void;turnstileToken:string;turnstileResetVersion:number;onTurnstileToken:(token:string)=>void}) {
  const [fulfilment,setFulfilment]=useState<'home_delivery'|'self_pickup'>('home_delivery')
  return <section className="contact-order" id="contact-order"><div className="contact-order-inner">
    <div className="order-how"><span className="eyebrow"><i/> {orderInfo.eyebrow}</span><h2>{orderInfo.titleFirst} <em>{orderInfo.titleSecond}</em></h2><ol className="order-steps">{orderInfo.steps.map((step,index)=><li key={step}><span>{index+1}.</span><p>{step}</p></li>)}</ol><div className="order-pills"><span><Check size={13}/> {orderInfo.prepaidLabel}</span><span><CalendarDays size={13}/> {orderInfo.advanceLabel}</span></div><div className="contact-details"><span><Bike size={17}/> {orderInfo.deliveryLabel}</span><span><MapPin size={17}/> {orderInfo.pickupLabel}</span><a href={phoneHref(bakeryInfo.phone)}><Phone size={18}/>{bakeryInfo.phone.replace('+91 ','').replaceAll(' ','')}</a></div></div>
    <form className="home-order-card" onSubmit={onSubmit} aria-busy={isSubmitting}>
      <div className="order-card-heading"><h3><ShoppingBag size={19}/> Your Order</h3><span><i/> PURE VEG</span></div>
      {cart.length===0?<button type="button" className="order-empty" onClick={onMenu}>Your order is empty — add items from the menu above.</button>:<div className="home-order-items">{cart.map(line=><div className="home-order-item" key={line.product.id+'-'+(line.option||'standard')}><span>{line.quantity} × {line.product.name}</span><b>{inr(line.unitPrice*line.quantity)}</b></div>)}</div>}
      <div className="order-contact-fields"><label><span className="sr-only">Your name</span><input name="name" required maxLength={100} placeholder="Your name"/></label><label><span className="sr-only">Phone number</span><input name="phone" required type="tel" maxLength={24} pattern="[+0-9][0-9 ()-]{7,23}" placeholder="Phone number"/></label></div>
      <label className="needed-date"><span>NEEDED BY (ORDER 1–2 DAYS IN ADVANCE)</span><input type="date" name="date" required min={minDate}/></label>
      <fieldset className="delivery-choice"><legend className="sr-only">Choose delivery or pickup</legend><label><input type="radio" name="fulfilment" value="home_delivery" checked={fulfilment==='home_delivery'} onChange={()=>setFulfilment('home_delivery')}/><span><Bike size={16}/> HOME DELIVERY</span></label><label><input type="radio" name="fulfilment" value="self_pickup" checked={fulfilment==='self_pickup'} onChange={()=>setFulfilment('self_pickup')}/><span><MapPin size={16}/> SELF PICKUP</span></label></fieldset>
      <label className="order-notes"><span className="sr-only">Delivery address</span><textarea name="address" rows={2} required={fulfilment==='home_delivery'} maxLength={500} placeholder={fulfilment==='home_delivery'?'Delivery address: flat, street, area and PIN code':'Pickup location can be confirmed with the bakery'}/></label>
      <label className="order-notes"><span className="sr-only">Optional order notes</span><textarea name="notes" rows={2} maxLength={1000} placeholder="Any notes? (optional)"/></label>
      <div className="home-order-total"><span>ORDER ESTIMATE</span><b>{inr(subtotal)}</b></div>
      <TurnstileChallenge onToken={onTurnstileToken} resetVersion={turnstileResetVersion}/>
      {orderError&&<p className="order-submit-message" role="alert">{orderError}</p>}{orderKeyConflict&&<button className="continue-link" type="button" onClick={startSeparateOrder}>Start a separate order</button>}
      <button className="place-order-button" type="submit" disabled={!cart.length||isSubmitting||orderKeyConflict||!turnstileToken}>{isSubmitting?'PLACING ORDER…':'PLACE ORDER'}</button>
      <a className="whatsapp-order-button" href={whatsappOrderUrl} target="_blank" rel="noreferrer"><MessageCircle size={16}/> SEND ON WHATSAPP</a>
      <p className="order-preview-note">Payment status stays pending until the bakery confirms it manually.</p><span className="sr-only">{itemCount} items in your order</span>
    </form>
  </div></section>
}
function CustomCakeModal({onClose}:{onClose:()=>void}) {
  const [submitted, setSubmitted] = useState(false)
  const [referenceNumber, setReferenceNumber] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileResetVersion, setTurnstileResetVersion] = useState(0)
  const submittingRef = useRef(false)

  async function submitInquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current) return
    if (!turnstileToken) {
      setError('Please complete secure verification before sending your inquiry.')
      return
    }
    const data = new FormData(event.currentTarget)
    const input: CreateCustomCakeInquiryInput = {
      customer_name: String(data.get('name') ?? ''),
      customer_phone: String(data.get('phone') ?? ''),
      occasion: String(data.get('occasion') ?? ''),
      flavour: String(data.get('flavour') ?? '') || null,
      size_label: String(data.get('size') ?? '') || null,
      preferred_date: String(data.get('date') ?? ''),
      cake_message: String(data.get('message') ?? '') || null,
      instructions: String(data.get('instructions') ?? '') || null,
      turnstile_token: turnstileToken,
    }

    submittingRef.current = true
    setIsSubmitting(true)
    setError('')
    try {
      const result = await createCustomCakeInquiry(input)
      setReferenceNumber(result.reference_number)
      setSubmitted(true)
    } catch (submissionError) {
      setError(submissionError instanceof Error
        ? submissionError.message
        : 'We could not send your inquiry. Please try again.')
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
      setTurnstileToken('')
      setTurnstileResetVersion((version) => version + 1)
    }
  }

  return <div className="overlay modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSubmitting) onClose() }}>
    <div className="custom-modal">
      <button className="modal-close icon-button" aria-label="Close custom cake form" onClick={onClose} disabled={isSubmitting}><X/></button>
      {submitted ? <div className="custom-success">
        <span className="success-icon"><Check size={24}/></span><span className="eyebrow">INQUIRY RECEIVED</span>
        <h2>Your idea sounds lovely.</h2><p>The bakery has received your request. We’ll be in touch to discuss the details.</p>
        <p className="customer-recap">REFERENCE NUMBER · <strong>{referenceNumber}</strong></p>
        <button className="button button-dark" onClick={onClose}>Lovely, thank you <Heart size={16}/></button>
      </div> : <>
        <span className="eyebrow">SOMETHING MADE JUST FOR YOU</span><h2>Let&apos;s dream up your cake.</h2>
        <p>Tell us a little about your celebration and we&apos;ll imagine the rest.</p>
        <form className="custom-form" onSubmit={submitInquiry} aria-busy={isSubmitting}>
          <div className="form-grid">
            <label className="field">Your name<input required name="name" maxLength={100} placeholder="Your name"/></label>
            <label className="field">Phone number<input required name="phone" type="tel" maxLength={24} pattern="[+0-9][0-9 ()-]{7,23}" placeholder="+91 98765 43210"/></label>
            <label className="field">The occasion<input required name="occasion" maxLength={120} placeholder="Birthday, anniversary..."/></label>
            <label className="field">Cake flavour<select name="flavour" defaultValue=""><option value="">Choose a flavour</option><option>Chocolate truffle</option><option>Vanilla</option><option>Red velvet</option><option>Lotus Biscoff</option><option>Something else</option></select></label>
            <label className="field">Cake size<select name="size" defaultValue=""><option value="">Choose a size</option><option>½ kg · serves 6–8</option><option>1 kg · serves 10–12</option></select></label>
            <label className="field">Preferred date<input required name="date" type="date" min={new Date().toISOString().slice(0,10)}/></label>
            <label className="field wide">Cake message<input name="message" maxLength={150} placeholder="What should we write on it?"/></label>
            <label className="field wide">Additional instructions<textarea name="instructions" rows={2} maxLength={1500} placeholder="Colours, design ideas, allergies..."/></label>
          </div>
          <TurnstileChallenge action="custom_cake_inquiry" purpose="inquiry" onToken={setTurnstileToken} resetVersion={turnstileResetVersion}/>
          {error && <p className="order-submit-message" role="alert">{error}</p>}
          <button className="button button-dark" type="submit" disabled={isSubmitting || !turnstileToken}>
            {isSubmitting ? 'Sending inquiry…' : 'Send cake inquiry'} <ArrowRight size={16}/>
          </button>
          <small>Your request will be sent securely to the bakery.</small>
        </form>
      </>}
    </div>
  </div>
}
