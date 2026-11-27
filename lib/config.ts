export const bakery = {
  name: "Shriya's Home Bakery", tagline: 'Pure Veg · Baked with Love',
  phone: '+91 80109 45780', whatsapp: 'https://wa.me/918010945780', instagram: 'https://instagram.com/',
  address: 'Vasai–Virar, India', hours: 'Tue – Sun · 10:00 am – 7:00 pm',
}

// Local copy keeps the approved storefront readable while remote public content loads or is unavailable.
// These values mirror the current homepage and are also the source for the idempotent content seed migration.
export const siteContentDefaults = {
  announcement: 'Freshly baked happiness, made with love',
  hero: {
    eyebrow: 'SWEET MOMENTS, HOMEMADE', titleFirst: "Shriya's", titleSecond: 'Home Bakery',
    description: 'A small-batch, 100% pure veg home bakery — cakes, cookies and little Indian classics, baked fresh to order and made with love.',
    vegBadge: '100% PURE VEG', preorderBadge: 'PREPAID · ORDER 1–2 DAYS AHEAD', whatsappLabel: 'Order on WhatsApp',
    menuLabel: 'View the menu', note: 'Freshly made in small batches, just for you',
    imageUrl: 'https://images.unsplash.com/photo-1549590143-d5855148a9d5?auto=format&fit=crop&w=1500&q=90',
    imageAlt: "Baker's hands sprinkling flour across a dark work surface",
  },
  signature: {
    eyebrow: 'A LITTLE TASTE OF THE TROPICS', title: 'Coconut Cheesecake',
    description: 'Creamy cheesecake with a tropical coconut touch. A little slice of sunshine, made fresh and finished with love.',
    imageUrl: 'https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=1000&q=85',
    imageAlt: 'Coconut cheesecake topped with fresh fruit', seal: "SHRIYA'S SIGNATURE", buttonLabel: 'Add signature slice',
  },
  menu: {
    eyebrow: 'THE MENU', titleFirst: 'Baked fresh,', titleSecond: 'to order.',
    preorderNote: 'Pre-orders are recommended, especially for signature items.',
    emptyTitle: 'No treats found', emptyDescription: 'Try another search, or browse the full menu.',
    emptyButton: 'Show all treats',
  },
  customCake: {
    eyebrow: 'YOUR DAY, YOUR CAKE', titleFirst: 'Made just for', titleSecond: 'your moment.',
    description: "Birthdays, anniversaries, little surprises or big celebrations—tell us what you're dreaming of, and we'll make it sweeter.",
    imageUrl: 'https://images.unsplash.com/photo-1557979619-445218f326b9?auto=format&fit=crop&w=1200&q=85',
    imageAlt: 'Hand decorated custom celebration cake', buttonLabel: 'Request a custom cake',
    note: 'Thoughtfully made, just for you',
  },
  about: {
    eyebrow: "WHY SHRIYA'S", title: 'A little more care in every bite.',
    features: [
      { title: '100% pure veg', description: 'Every bake is made without eggs, with the same soft crumb and celebratory joy.' },
      { title: 'Small-batch goodness', description: 'We bake fresh to order, so your treats arrive at their happiest and most delicious.' },
      { title: 'Made for your moment', description: "From everyday chai to your biggest day, there's a little something made for it." },
    ],
  },
  orderInfo: {
    eyebrow: 'HOW TO ORDER', titleFirst: "Let's make your sweet cravings", titleSecond: 'extra special.',
    steps: ['Pick your bakes from the menu.', 'Send your order — on WhatsApp or right here.', 'Pay prepaid to confirm; we bake it fresh.'],
    prepaidLabel: 'PREPAID ORDERS', advanceLabel: 'ORDER 1–2 DAYS IN ADVANCE',
    deliveryLabel: 'Home delivery (within Vasai–Virar)', pickupLabel: 'Self pickup available',
  },
  footer: {
    description: "Little homemade joys, made with care, shared with love. Pure vegetarian bakes for all of life's sweet moments.",
    instagramLabel: 'A little more sweetness on Instagram', menuLabel: 'Our menu',
    customLabel: 'Custom cake inquiry', whyLabel: 'Why us', takeALookLabel: 'TAKE A LOOK', sayHelloLabel: 'SAY HELLO',
    closingLine: 'Made with a little extra sweetness',
  },
  bakery,
}
