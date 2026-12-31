# Flash Page: Official Shopify Theme App Extension

Flash Page for Shopify is an official **Online Store 2.0 Theme App Extension** (App Embed Block) that delivers instant, zero-latency speculative page loads to Shopify stores while guaranteeing 100% protection for cart, checkout, and customer sessions.

---

## 1. Extension Directory Structure

```
integrations/shopify/
├── shopify.extension.toml          # Shopify CLI 3.x extension manifest
├── blocks/
│   └── flash-page.liquid           # App Embed Block targeting body with full Theme Customizer schema
├── snippets/
│   └── flash-page-helper.liquid    # Reusable Liquid helper for product cards, cart exemptions & quick-buy
├── assets/
│   ├── flashpage.min.js            # Compiled Full Edition (57.2 KB min / 14.5 KB gz)
│   └── flashpage.lite.min.js       # Compiled Lite Edition (34.8 KB min / 9.0 KB gz)
└── README.md                       # Comprehensive Shopify integration guide
```

---

## 2. Deployment via Shopify CLI 3.x

If you are packaging Flash Page into a public or custom Shopify App:

### Step 1: Copy to your Shopify App Project
Copy the `integrations/shopify/` directory into your Shopify app repository under `extensions/`:

```bash
cp -r integrations/shopify <your-shopify-app-dir>/extensions/flash-page
```

### Step 2: Test locally in your development store
Run the Shopify CLI development server to preview the extension in your theme editor:

```bash
cd <your-shopify-app-dir>
shopify app dev
```

### Step 3: Deploy to the Shopify Partner Dashboard
Deploy the extension version to your Shopify App:

```bash
shopify app deploy
```

---

## 3. Merchant Activation via Shopify Theme Editor

Merchants can enable Flash Page with a single click without modifying their theme code:

1. In the Shopify Admin, navigate to **Online Store -> Themes**.
2. Click **Customize** next to the active theme.
3. In the left sidebar, click the **App Embeds** icon (third icon down).
4. Find **Flash Page Speed** and toggle the switch to **On**.
5. Customize settings directly in the theme customizer:
   - **Bundle Edition:** Choose between Full Edition or Lite Edition.
   - **Preload Strategy:** Select hover delay (65ms, 120ms), mousedown, intent cone, or viewport.
   - **Speculation Mode:** Toggle between `prerender` (instant 0ms) or `prefetch` (document cache).
   - **Link Scoping:** Toggle query string preloading (`?sort_by=`, `?page=`) and external origin links.
   - **Predictive Intelligence 2.0:** Configure Markov AI persistence (`session`, `indexeddb`, `memory`) and Server-Seeded Markov Priors (`markov_seeds`).
   - **Subresource & ES Module Warming:** Enable CSS/font warming (`subresources`), ES module `modulepreload` warming, and CDN Preconnect 2.0.
   - **E-Commerce Safeguards:** Ensure Cart Safeguards is active (protects `/cart` and `/checkout`).
   - **Custom Exclusions:** Add store-specific paths to exclude (e.g. `/gift-card, /wholesale`).
   - **DevTools HUD:** Enable HUD overlay (can be restricted to store admins / design mode).
6. Click **Save** in the top right corner.

---

## 4. E-Commerce Safeguards for Shopify Stores

Flash Page includes native protections built specifically for Shopify's architecture:

* **Checkout Route Protection:** Automatically prevents prefetching on `/cart`, `/cart/*`, `/checkout`, and hosted checkout domains (`checkout.shopify.com`).
* **Customer Account Isolation:** Blocks speculation on `/account`, `/account/login`, `/account/register`, and bot challenge routes (`/challenge`).
* **Shopify Ajax Cart Protection:** Automatically excludes Ajax cart mutation requests:
  - `/cart/add` and `/cart/add.js`
  - `/cart/change` and `/cart/change.js`
  - `/cart/clear` and `/cart/clear.js`
* **Cart Drawer Shield:** Automatically blocks buttons with `name="checkout"`, `name="add"`, `[data-cart-action]`, and `.cart__checkout-button`.
* **Server 429/503 Protection:** Automatically pauses prefetching site-wide for 30s to 300s if Shopify servers return HTTP 429 (Too Many Requests), protecting store stability.

---

## 5. Theme Developer Helpers ([`snippets/flash-page-helper.liquid`](file:///Users/amitdudhat/Documents/JS%20Project/git%20project/FlashPage/integrations/shopify/snippets/flash-page-helper.liquid))

Theme developers can optimize specific elements in Shopify themes using the helper snippet:

### Prioritize Bestseller Products:
```liquid
<a href="{{ product.url }}" {% render 'flash-page-helper', target: 'product-card', is_priority: true %}>
  {{ product.title | escape }}
</a>
```

### Exempt Custom Action Buttons:
```liquid
<button type="submit" {% render 'flash-page-helper', target: 'cart-exempt' %}>
  Add to Cart
</button>
```

---

## 6. Shopify App Store Review Compliance

This extension complies with all Shopify App Store review guidelines:

1. **Theme App Extension Required:** Uses an App Embed block instead of deprecated `ScriptTag` API or theme liquid file edits.
2. **Clean 1-Click Uninstall:** Disabling the app embed in the Theme Editor or uninstalling the app removes 100% of the assets with zero leftover theme code.
3. **Storefront Performance Standards:** Pure vanilla JavaScript with zero external dependencies, loaded with `type="module"` asynchronously to ensure no blocking of the main thread.
4. **GDPR & Privacy:** Runs all Markov models and prefetch queues locally in client memory (`localStorage` / `IndexedDB`) with zero customer PII storage.
