# Shopify Integration Guide

Flash Page integrates seamlessly into **Shopify Online Store 2.0** themes (including Dawn, Refresh, Sense, Prestige, and custom themes) to accelerate product browsing while strictly safeguarding shopping cart sessions and adhering to all Shopify App Store requirements.

---

## 1. Official Theme App Extension (App Embed Block)

The recommended, zero-code method to install Flash Page in Shopify is using the official **Theme App Extension** located in [`integrations/shopify/`](file:///Users/amitdudhat/Documents/JS%20Project/git%20project/FlashPage/integrations/shopify/):

* **App Embed Block:** [`integrations/shopify/blocks/flash-page.liquid`](file:///Users/amitdudhat/Documents/JS%20Project/git%20project/FlashPage/integrations/shopify/blocks/flash-page.liquid)
* **Theme Helper Snippet:** [`integrations/shopify/snippets/flash-page-helper.liquid`](file:///Users/amitdudhat/Documents/JS%20Project/git%20project/FlashPage/integrations/shopify/snippets/flash-page-helper.liquid)
* **Compiled Assets:** [`integrations/shopify/assets/`](file:///Users/amitdudhat/Documents/JS%20Project/git%20project/FlashPage/integrations/shopify/assets/)

### Merchant Activation via Shopify Theme Editor:
1. In the Shopify Admin, navigate to **Online Store -> Themes**.
2. Click **Customize** on the active theme.
3. In the left navigation, select **App Embeds** (third icon down).
4. Toggle **Flash Page Speed** to **On**.
5. Configure your preferred settings across all **25 Shopify OS 2.0 schema controls**:
   * **Engine & Scoping:** Edition (`full`/`lite`), Intensity (`65`, `120`, `300`, `mousedown`, `mousedown-only`, `intent-cone`, `viewport`, `viewport-all`), Speculation Mode (`prerender`, `prefetch`, `no`), Max Concurrent (`1-6`), Delay on Hover, Query Strings, and External Links.
   * **E-Commerce Safeguards:** Cart & Checkout Protection, Priority Queue, and Custom Exclusions.
   * **Intelligence & Subresources:** Markov AI (`session`, `indexeddb`, `memory`), Server-Seeded Markov Priors (`markov_seeds`), Subresource CSS/Font Warming, ES Module Warming (`modulepreload`), CDN Preconnect 2.0, Cross-Origin Privacy Proxy, and Service Worker Companion.
   * **Observability & HUD:** Heatmap Isolation, Telemetry Exporter (`ga4`, `datadog`, `sentry`, `otel`), Beacon URL, Admin-only DevTools HUD, and Debug logging.
6. Click **Save**.

### Why This Follows All Shopify Rules:
* **No Theme Code Pollution:** Zero manual edits to `theme.liquid`.
* **Clean 1-Click Uninstall:** Disabling or uninstalling removes 100% of injected code automatically.
* **Storefront Performance:** Pure vanilla JavaScript with 0 dependencies, loaded via `type="module"` with low network priority.

---

## 2. Manual Integration via Theme Snippet (No-App Method)

### Step 1: Create `snippets/flash-page.liquid`
In your Shopify Admin, navigate to **Online Store -> Themes -> Actions -> Edit Code**. Under the **Snippets** folder, click **Add a new snippet** named `flash-page.liquid`:

```liquid
{% comment %}
  Flash Page v1.4.0 - Enterprise Speculative Prefetching
{% endcomment %}

<!-- Flash Page Script with Theme Configuration -->
<script 
  type="module" 
  src="{{ 'flashpage.min.js' | asset_url }}"
  data-flash-intensity="65"
  data-flash-specrules="prerender"
  data-flash-cart-safeguards
  data-flash-priority-queue
  data-flash-preconnect-cdn
></script>

<script>
  // Extended Shopify route exclusions and configuration
  window.flashPageConfig = {
    intensity: 65,
    specrules: 'prerender',
    cartSafeguards: true,
    filter: function(url) {
      // Safeguard Shopify checkout and dynamic cart operations
      var path = url.pathname.toLowerCase();
      if (path.indexOf('/cart') !== -1 || path.indexOf('/checkout') !== -1) {
        return false;
      }
      if (path.indexOf('/account') !== -1 || path.indexOf('/challenge') !== -1) {
        return false;
      }
      return true;
    }
  };
</script>
```

### Step 2: Upload Assets
Under the **Assets** folder, click **Add a new asset** and upload `flashpage.min.js` from the Flash Page release.

### Step 3: Include in `layout/theme.liquid`
Open `layout/theme.liquid` and include the snippet immediately before the closing `</body>` tag:

```liquid
    {% render 'flash-page' %}
  </body>
</html>
```

---

## 2. Shopify Cart & Checkout Safeguards

E-commerce stores must never allow background speculative prefetch requests to trigger accidental purchases or modify cart quantities. Flash Page includes native protections for Shopify:

### Automatic Exclusions:
* `/cart` and `/cart/*`
* `/checkout` and Shopify Hosted Checkout domains (`checkout.shopify.com`)
* `/account`, `/account/login`, `/account/register`
* Bot challenge routes (`/challenge`)
* Ajax cart endpoints (`/cart/add.js`, `/cart/change.js`, `/cart/clear.js`)

### Cart Drawer & Quick Buy Button Shielding:
For themes using slide-out cart drawers (such as the Dawn theme cart drawer), attach `data-no-flash` to action buttons and remove links:

```liquid
<!-- snippets/cart-drawer.liquid -->
<button 
  type="submit" 
  name="checkout" 
  class="cart__checkout-button button"
  data-no-flash
>
  {{ 'sections.cart.checkout' | t }}
</button>

<!-- Cart Item Removal Link -->
<a 
  href="{{ item.url_to_remove }}" 
  class="button button--tertiary"
  data-no-flash
>
  {{ 'sections.cart.remove' | t }}
</a>
```

---

## 3. Highlighting High-Intent Product Links

In your product grid templates (e.g. `snippets/card-product.liquid`), you can prioritize prefetching for bestsellers or collection items:

```liquid
<!-- snippets/card-product.liquid -->
<a 
  href="{{ card_product.url }}" 
  class="full-unstyled-link"
  data-flash-priority="high"
  data-flash-specrules="prerender"
>
  {{ card_product.title | escape }}
</a>
```

---

## 4. Best Practices in Shopify

1. **Asset URL Filter**: Always load the script via `{{ 'flashpage.min.js' | asset_url }}` so Shopify serves it from its global Cloudflare CDN with aggressive HTTP caching.
2. **Third-Party Review Apps**: Flash Page's `MutationObserver` automatically binds to dynamic product reviews (Judge.me, Yotpo, Loox) when customer review modals or tabs open.
3. **Currency & Language Selectors**: If your store uses Shopify Markets with currency switchers (`/en-ca`, `/fr`), Flash Page seamlessly pre-warms localized routes.
