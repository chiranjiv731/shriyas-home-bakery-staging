-- Phase 2 storefront seed. Safe to rerun: stable product slugs/content keys use DO NOTHING.
-- Values are copied from lib/products.ts, lib/config.ts, and the existing homepage.

insert into public.products (
  slug, name, category, description, price, unit_label, image_url, image_alt, badge, sort_order, is_available
) values
  ('cinnamon-roll', 'Cinnamon Roll with Frosting', 'Bakes', 'Soft, warm rolls with creamy vanilla frosting.', 130, 'PER ROLL', 'https://images.unsplash.com/photo-1509365465985-25d11c17e812?auto=format&fit=crop&w=1000&q=85', 'Cinnamon Roll with Frosting', null, 0, true),
  ('classic-tiramisu', 'Classic Tiramisu', 'Desserts', 'Layers of coffee-soaked biscuits and mascarpone cream.', 220, 'PER BOX', 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?auto=format&fit=crop&w=1000&q=85', 'Classic Tiramisu', null, 1, true),
  ('rasmalai-tiramisu', 'Rasmalai Tiramisu', 'Desserts', 'A desi twist to a classic favourite.', 240, 'PER BOX', 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=1000&q=85', 'Rasmalai Tiramisu', null, 2, true),
  ('ferrero-tiramisu', 'Ferrero Nutella Tiramisu', 'Desserts', 'Rich layers with Nutella & Ferrero goodness.', 260, 'PER BOX', 'https://images.unsplash.com/photo-1557979619-445218f326b9?auto=format&fit=crop&w=1000&q=85', 'Ferrero Nutella Tiramisu', null, 3, true),
  ('coconut-cheesecake', 'Coconut Cheesecake', 'Desserts', 'Creamy cheesecake with a tropical coconut touch.', 280, 'PER SLICE', 'https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=1000&q=85', 'Coconut cheesecake topped with fresh fruit', 'SIGNATURE', 4, true),
  ('choc-chip-cookies', 'Chocolate Chip Cookies', 'Cookies', 'Classic, chewy & loaded with chocolate chips.', 120, 'FOR 4 PCS', 'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=1000&q=85', 'Chocolate Chip Cookies', null, 5, true),
  ('nutella-cookies', 'Nutella Stuffed Chocolate Cookies', 'Cookies', 'Soft chocolate cookies with a luscious Nutella center.', 150, 'FOR 4 PCS', 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&w=1000&q=85', 'Nutella Stuffed Chocolate Cookies', null, 6, true),
  ('coconut-laddu', 'Coconut Laddu', 'Sweets', 'Traditional, delicious & wholesome.', 100, 'FOR 6 PCS', 'https://images.unsplash.com/photo-1590080877777-3e0b3a650352?auto=format&fit=crop&w=1000&q=85', 'Coconut Laddu', null, 7, true)
on conflict (slug) do nothing;

insert into public.site_content (key, value, is_public) values
  ('announcement', $$"Freshly baked happiness, made with love"$$::jsonb, true),
  ('bakery', $$
    {"name":"Shriya's Home Bakery","tagline":"Pure Veg · Baked with Love","phone":"+91 80109 45780","whatsapp":"https://wa.me/918010945780","instagram":"https://instagram.com/","address":"Vasai–Virar, India","hours":"Tue – Sun · 10:00 am – 7:00 pm"}
  $$::jsonb, true),
  ('hero', $$
    {"eyebrow":"SWEET MOMENTS, HOMEMADE","titleFirst":"Shriya's","titleSecond":"Home Bakery","description":"A small-batch, 100% pure veg home bakery — cakes, cookies and little Indian classics, baked fresh to order and made with love.","vegBadge":"100% PURE VEG","preorderBadge":"PREPAID · ORDER 1–2 DAYS AHEAD","whatsappLabel":"Order on WhatsApp","menuLabel":"View the menu","note":"Freshly made in small batches, just for you","imageUrl":"https://images.unsplash.com/photo-1549590143-d5855148a9d5?auto=format&fit=crop&w=1500&q=90","imageAlt":"Baker's hands sprinkling flour across a dark work surface"}
  $$::jsonb, true),
  ('signature', $$
    {"eyebrow":"A LITTLE TASTE OF THE TROPICS","title":"Coconut Cheesecake","description":"Creamy cheesecake with a tropical coconut touch. A little slice of sunshine, made fresh and finished with love.","imageUrl":"https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=1000&q=85","imageAlt":"Coconut cheesecake topped with fresh fruit","seal":"SHRIYA'S SIGNATURE","buttonLabel":"Add signature slice"}
  $$::jsonb, true),
  ('menu', $$
    {"eyebrow":"THE MENU","titleFirst":"Baked fresh,","titleSecond":"to order.","preorderNote":"Pre-orders are recommended, especially for signature items.","emptyTitle":"No treats found","emptyDescription":"Try another search, or browse the full menu.","emptyButton":"Show all treats"}
  $$::jsonb, true),
  ('customCake', $$
    {"eyebrow":"YOUR DAY, YOUR CAKE","titleFirst":"Made just for","titleSecond":"your moment.","description":"Birthdays, anniversaries, little surprises or big celebrations—tell us what you're dreaming of, and we'll make it sweeter.","imageUrl":"https://images.unsplash.com/photo-1557979619-445218f326b9?auto=format&fit=crop&w=1200&q=85","imageAlt":"Hand decorated custom celebration cake","buttonLabel":"Request a custom cake","note":"Thoughtfully made, just for you"}
  $$::jsonb, true),
  ('about', $$
    {"eyebrow":"WHY SHRIYA'S","title":"A little more care in every bite.","features":[{"title":"100% pure veg","description":"Every bake is made without eggs, with the same soft crumb and celebratory joy."},{"title":"Small-batch goodness","description":"We bake fresh to order, so your treats arrive at their happiest and most delicious."},{"title":"Made for your moment","description":"From everyday chai to your biggest day, there's a little something made for it."}]}
  $$::jsonb, true),
  ('orderInfo', $$
    {"eyebrow":"HOW TO ORDER","titleFirst":"Let's make your sweet cravings","titleSecond":"extra special.","steps":["Pick your bakes from the menu.","Send your order — on WhatsApp or right here.","Pay prepaid to confirm; we bake it fresh."],"prepaidLabel":"PREPAID ORDERS","advanceLabel":"ORDER 1–2 DAYS IN ADVANCE","deliveryLabel":"Home delivery (within Vasai–Virar)","pickupLabel":"Self pickup available"}
  $$::jsonb, true),
  ('footer', $$
    {"description":"Little homemade joys, made with care, shared with love. Pure vegetarian bakes for all of life's sweet moments.","instagramLabel":"A little more sweetness on Instagram","menuLabel":"Our menu","customLabel":"Custom cake inquiry","whyLabel":"Why us","takeALookLabel":"TAKE A LOOK","sayHelloLabel":"SAY HELLO","closingLine":"Made with a little extra sweetness"}
  $$::jsonb, true)
on conflict (key) do nothing;
