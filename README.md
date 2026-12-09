# LEON Store (React + Node)

Premium jewellery e-commerce site. Phase 1: the home page plus an admin panel that edits all of it.

## Run locally

```bash
npm run install:all   # first time only
npm run dev           # site → http://localhost:5530   admin → http://localhost:5530/admin
```

- API (Express) runs on :5050; Vite proxies `/api` and `/uploads` to it.
- Admin password: `server/.env` → `ADMIN_PASSWORD` (change it before going live, along with `TOKEN_SECRET`).

## Where things live

| Path | What |
|---|---|
| `server/src/index.js` | API: `/api/home`, `/api/admin/login`, `/api/upload`, `/api/media` |
| `server/data/home.json` | Saved home page content (created from `defaultHome.js` on first run); last 30 saves kept in `data/backups/` |
| `server/uploads/` | Uploaded images and videos |
| `client/src/components/sections/` | Section types: `VideoHero`, `Banner`, `TextBlock`, `Services`, `Newsletter` |
| `client/src/admin/schemas.js` | Admin form fields for each section type, header, footer and colours |

To add a new section type: write a component in `components/sections/`, register it in `SectionRenderer.jsx`, and add its fields to `SECTION_TYPES` in `admin/schemas.js`.

## Shop & products

- Pages: `/shop`, `/category/:slug`, `/product/:slug` (`client/src/pages/Shop.jsx`, `Product.jsx`).
- Data: `server/data/products.json` and `categories.json` (imported from leonrare.com on 2026-12-08). Photos in `server/uploads/products/`.
- A product has `options` (Colour dots / boxes such as Size, Style), `variants` (one per combination: price, stock, SKU), `media` (each photo tagged with the option values it shows) and optional `model3d` (GLB, metal colour per finish, different model per Style).
- An option named "Size" must be chosen by the customer before Add to bag.
- Admin → Products: create/edit/delete, variant price & stock table, photo tagging, 3D model settings. Draft products are hidden (preview with `?preview=1` while signed in).
- Bag and wishlist are stored in the browser for now (`client/src/lib/store.js`) until checkout/accounts are built.

## Checkout & payments

- Pages: `/cart`, `/checkout`, `/order/:id` (confirmation), `/wishlist`.
- Prices, delivery and stock are always recalculated on the server (`server/src/orders.js`); orders are saved in `server/data/orders.json` (numbers LEON-1001…).
- Razorpay: Admin → Payments (Key ID, Key Secret, webhook secret). The server creates the Razorpay order, the payment window opens, and the server verifies the signature (`/api/checkout/verify`). The webhook `/api/razorpay/webhook` also marks orders paid if the customer closes the browser early.
- Cash on delivery can be switched on in Admin → Payments.
- Secrets live only in `server/data/settings.json`; the admin sees them masked, visitors never see them.

## Admin (`/admin`, password in `server/.env`)

Sidebar sections: Dashboard, Home page (live preview), Mega menu, Header, Footer, Social media, Colours & effects, Products, Categories, Product page texts, Orders, Bag & checkout texts, Payments, Delivery, Pixel & custom code, Instagram, Store details, Media library.

- Custom code (head / body start / body end) and the Meta Pixel are injected by the server into every page in production (`npm start`), not in the Vite dev server.
- Instagram feed: paste a long-lived token from the Instagram API (Instagram Login) in Admin → Instagram; without it, the hand-picked posts of the Instagram section are shown.

## Accounts, menu & popups (2026-12-08)

- Customers must create an account (name, email, mobile) before ordering: `/account`, and step 1 of `/checkout`. Data in `server/data/customers.json`.
- Phone OTP: Admin → Customer accounts. `console` provider prints the code in the server log (testing); `msg91` is wired but untested. Until OTP is on, returning customers log in with mobile + sign-up email.
- Admin login is Admin ID + password (hashed in `server/data/admin.json`), changeable in Admin → Admin login. `ADMIN_PASSWORD` in `.env` is only the first-run default.
- Header: Cartier layout (utility links · logo · icons, menu row below), lion cub over the logo (`CubPeek.jsx`, toggle in Admin → Header), bag dropdown (`MiniCart.jsx`).
- Categories ticked “Show in menu” become mega-menu tabs automatically on menu items with “Add categories automatically”.
- Offer popup: Admin → Offer popup (preview with `/?offer=1`).
- Newsletter sign-ups are saved and listed in Admin → Customers (CSV export).

## Currencies & location

- First visit: a LEON card asks for location → browser permission → country (reverse-geocoded in the visitor's browser by api.bigdatacloud.net). Refused → guessed from the time zone. Visitors can change it from the location link in the header.
- Admin → Currencies & location: which countries use which currency, rate (1 unit = ₹), rounding, and a fallback currency. Exact per-currency prices can be typed on each variant (Products → Options & variants).
- Orders are always charged in ₹ and delivered within India; other currencies are for display.

## Pages & mobile (2026-12-08)

- Content pages live in `server/data/pages.json` (imported from leonrare.com): about, contact, faqs, care, services, shipping-policy, refund-policy, terms, privacy-policy, track-order. Edit/add/delete in Admin → Pages; any slug works at `/<slug>`.
- Contact form → Admin → Messages (`data/messages.json`). Track Order uses order number + checkout email.
- Phone-only media: hero `videoMobile` / `mobileImage`, banners `mobileImage`, newsletter `mobileImage`, page `heroMobileImage`.
- Mobile/iOS: Lenis is off on touch screens; footer is an accordion on phones; safe-area insets; hover effects only on mouse devices; inputs ≥16px.

## Effects & speed

- Scroll effects: `client/src/lib/scrollFx.js` — one shared loop. Banners pick an effect in Admin (zoom out, zoom in, parallax, cinematic drift, curtain reveal). Hero video zooms/darkens as you scroll away; card and gallery photos drift inside their frames.

- Snow: `client/src/components/Snow.jsx` — on Dec–Feb automatically (Admin → Colours → Snow effect: auto/on/off, amount). Test any time with `?snow=on`.
- Smooth scroll: Lenis (`client/src/lib/useSmoothScroll.js`), wheel/trackpad only; touch stays native.
- Images: any `/uploads/x.jpg?w=1080` is resized to WebP on demand and cached in `server/uploads/.cache`. Uploads are converted to WebP automatically.
- Videos: uploads are re-encoded with faststart + a 720p copy + poster (needs ffmpeg on the server). Phones/laptops/slow internet get the 720p file.
- Production HTML embeds the home content and preloads the hero poster; JS/CSS cached for a year; gzip on.

## Production

```bash
npm run build && npm start   # Express serves client/dist plus the API on $PORT
```

## Next phases

1. ~~Products: catalogue, categories, variants, 3D~~ ✓
2. ~~Cart, checkout, Razorpay, orders~~ ✓ — still to do: customer accounts, order emails
3. Product and order management in the admin
4. Move content and products from JSON to a database (PostgreSQL or MongoDB)

## Database (MySQL)
All store data lives in MySQL (see `server/src/db.js` for the tables). Connection details go in `server/.env`:

```
DB_HOST=localhost
DB_PORT=3306
DB_NAME=leon_store
DB_USER=leon
DB_PASSWORD=…
# only on a Mac with MySQL 8/9: DB_SOCKET=/tmp/mysql.sock
```

Tables are created automatically on start. Orders, customers, newsletter sign-ups, bags, wish lists and the
activity history are never deleted. To move to Hostinger: create a database in hPanel → Databases, then copy the data with
`mysqldump leon_store > leon_store.sql` here and import that file in phpMyAdmin there (do not rely on the old JSON files in `server/data/` — they are only the snapshot from before the move).
