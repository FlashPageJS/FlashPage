# Security, Privacy & Health Safeguards

Flash Page incorporates a multi-layer enterprise security architecture and defensive boundary enforcement system. These controls guarantee that speculative prefetching never executes destructive operations, leaks sensitive user sessions, pollutes JavaScript prototypes, or overwhelms backend servers.

---

## 1. E-Commerce Cart & Mutation Safeguards

Speculative prefetching must never trigger unintended cart mutations, order modifications, or session alterations. When `cartSafeguards: true` is active (the default), Flash Page automatically enforces strict path, query, and DOM attribute filters across all engines:

### Protected Path Patterns:
* `/cart`, `/cart/*`
* `/checkout`, `/checkout/*`
* `/basket`, `/basket/*`
* `/bag`, `/shopping-cart`, `/shopping-basket`, `/my-cart`
* `/orders`, `/order/*`
* `/my-account`, `/customer/account`, `/account`
* `/billing`, `/payment`

### Protected Query Strings:
* `?add-to-cart=` (WooCommerce, Shopify)
* `?wc-ajax=` (WooCommerce AJAX endpoints)
* `?empty-cart=`
* `?remove_item=`, `?undo_item=`
* `?cart_action=`, `?cart-action=`

### Protected Button & Form Attributes:
* `.add_to_cart_button`, `.single_add_to_cart_button`, `.ajax_add_to_cart`
* `[data-cart-action]`
* `[data-add-to-cart]`
* `[data-woocommerce]`
* `.cart__checkout-button`

---

## 2. Server Backpressure & DoS Protection (HTTP 429 / 503)

If an origin server experiences heavy traffic spikes or rate-limiting thresholds, Flash Page acts as a responsible client to protect backend infrastructure:

1. **Status Code Interception:** When a speculative background request encounters an HTTP **429 (Too Many Requests)** or **503 (Service Unavailable)** response, Flash Page intercepts the status code.
2. **Standard Header Parsing:** It parses the standard HTTP `Retry-After` header, supporting both delta-seconds (e.g. `Retry-After: 120`) and HTTP-date formats (RFC 9110).
3. **Safety Caps:** If no header is supplied, it defaults to **30 seconds** of cooldown. To prevent denial-of-service via excessively large header values, backpressure is safety-capped at a maximum of **300 seconds (5 minutes)**.
4. **Queue Halting & Discard:** In `src/queue.js`, `processQueue()` verifies `isServerHealthy()`. While backpressure is active, all pending speculative requests in the queue are immediately discarded, and preloading is completely halted site-wide.
5. **Automatic Recovery:** Once the cooldown window elapses, `isServerHealthy()` returns `true`, and standard user-intent prefetching resumes automatically without requiring page reloads.

You can inspect server health programmatically:
```javascript
import { isServerHealthy, status } from 'flash-page'

if (!isServerHealthy()) {
    console.warn('Origin server under backpressure. Speculative prefetching suspended.')
}
```

---

## 3. WHATWG Backslash Protocol-Relative Hostname Evasion Defense

Under the WHATWG URL standard, URLs with leading backslashes (such as `/\evil-phishing.com`, `\\evil-phishing.com`, or `\evil-phishing.com`) are resolved by modern browser engines as protocol-relative hostnames (`https://evil-phishing.com/`).

In unhardened prefetch libraries, attackers can exploit this behavior to bypass same-origin checks (`allowExternalLinks: false`) and trigger preloading or credential leakage to phishing origins.

### Defensive Implementation:
In `src/guards.js`, `isUrlPreloadable()` performs an upfront validation before passing URLs to the WHATWG parser:
```javascript
const rawTrimmed = url.trim()
if (rawTrimmed.startsWith('\\') || rawTrimmed.startsWith('/\\') || rawTrimmed.startsWith('\\/')) {
    return false
}
```
Any URL starting with a backslash or slash-backslash sequence is immediately rejected.

---

## 4. Service Worker Sensitive Endpoint & Mutation Query Defense

The Flash Page Companion Service Worker (`src/sw.js` / `flashpage.sw.js`) provides streaming cache acceleration via the Cache Storage API. To prevent sensitive user data, authentication states, or mutation actions from entering client-side storage:

1. **Strict Path & Query Guard (`isSensitivePath`):** The service worker evaluates both pathnames and query strings against all cart, checkout, billing, admin, and account patterns.
2. **Multi-Pass URI Decoding (`safeDecode`):** Decodes percent-encoded characters up to 2 passes to detect obfuscated attacks (e.g. `%252fadmin` or `%2fcart`).
3. **RFC 9111 Cache-Control Compliance:** The service worker inspects response headers and immediately bypasses caching if the origin specifies:
   * `Cache-Control: no-store`
   * `Cache-Control: private`
4. **HTTP Status Verification:** Only successful HTTP 200 responses are cached. 4xx and 5xx responses are never stored.

---

## 5. Service Worker Registration URI Scheme Validation

In `src/sw-register.js`, the `registerServiceWorker()` helper validates the provided script path before passing it to `navigator.serviceWorker.register()`:
* Rejects empty or non-string paths.
* Strips control characters and whitespace.
* Explicitly blocks dangerous URI schemes (`javascript:`, `data:`, `vbscript:`).

```javascript
export async function registerServiceWorker(swPath = '/flashpage.sw.js', options = {}) {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null
    if (!swPath || typeof swPath !== 'string') return null
    const stripped = swPath.trim().toLowerCase().replace(/[\x00-\x20\s]/g, '')
    if (stripped.startsWith('javascript:') || stripped.startsWith('data:') || stripped.startsWith('vbscript:')) {
        return null
    }
    return navigator.serviceWorker.register(swPath, options)
}
```

---

## 6. Subresource Preconnect Origin Protocol Validation

The public API `preconnectOrigins()` and the automated CDN preconnect engine (`preconnectCdn: true`) establish early TCP/TLS handshakes for external resource domains.

### Defensive Validation:
In `src/subresources.js`, all raw origins are parsed through `new URL(rawOrigin)` and strictly validated:
```javascript
const parsed = new URL(rawOrigin)
if (!['http:', 'https:'].includes(parsed.protocol)) continue
const safeOrigin = parsed.origin
```
* **Protocol Isolation:** Only `http:` and `https:` origins are permitted. Non-HTTP schemes (`javascript:`, `data:`, `file:`) are discarded.
* **Origin Extraction:** Only `parsed.origin` (scheme, host, and port) is injected into `<link rel="preconnect">` and `<link rel="dns-prefetch">` elements, stripping paths, parameters, or fragments.
* **Connection Cap:** Preconnected origins are capped at **20 unique origins** per page session to prevent socket pool exhaustion.

---

## 7. Markov AI Tampered Storage & Prototype Pollution Sanitization

The Markov predictive navigation model reads historic transition data from client storage (`localStorage` or `IndexedDB`). In shared or untrusted environments, storage keys could be tampered with by third-party scripts.

### Defensive Implementation:
In `src/markov.js`, the `sanitizeMatrix()` routine enforces deep object hygiene:
1. **Forbidden Key Rejection:** Keys matching `__proto__`, `constructor`, or `prototype` are stripped to prevent Prototype Pollution.
2. **Numeric Validation:** Destination counts must be positive, finite numbers. `NaN`, `Infinity`, and negative values are discarded.
3. **Count Cap:** Transition counts are bounded to a maximum of 100,000 to prevent integer overflow.
4. **Dimension Bounds:** Transition matrices are capped at **50 source paths** and **5 destinations** per path, occupying less than 1 KB of storage.

---

## 8. Mixed-Content Telemetry Downgrade Prevention

When transmitting navigation metrics via `beaconUrl`:
* If the current document is hosted over `https://`, Flash Page verifies that `beaconUrl` also uses `https:`.
* Plaintext `http://` beacon destinations are rejected on HTTPS origins, preventing mixed-content warnings and network eavesdropping.

---

## 9. HTMX, Turbo & Rails State Mutation Verbs

Hypermedia-driven applications use custom link attributes to trigger state changes. Flash Page automatically identifies and excludes mutation links across:
* **HTMX:** `hx-post`, `hx-delete`, `hx-put`, `hx-patch`
* **Turbo / Hotwire:** `data-turbo-method="post"`, `data-turbo-method="delete"`
* **Rails UJS:** `data-method="post"`, `data-method="delete"`
* **Standard Links:** `[download]`, `[rel~="nofollow"]`, `target="_blank"`

Both runtime link checks and Chromium Speculation Rules document selectors exclude these patterns.

---

## 10. Multi-Pass Percent-Encoding Evasion Defense

Attackers sometimes attempt to bypass prefetch filters by double-encoding sensitive paths (e.g. `/%2564elete` or `/%2563art`).

Flash Page executes recursive multi-pass URI decoding (`safeDecodeURI`) across pathnames and query strings. It normalizes all percent-encoded representations before evaluating blacklist filters, neutralizing evasion attempts.

---

## 11. CSP Nonce Sanitization & Inline Script Closing Tag Breakout Escaping

When injecting native Speculation Rules:
1. **CSP Nonce Sanitization:** If a Content Security Policy nonce is configured (`nonce: '...'` or `data-flash-nonce`), Flash Page strips characters capable of attribute breakout (`replace(/["'<>]/g, '')`), ensuring safe attribute insertion.
2. **Inline Script Escaping:** Speculation rules JSON strings automatically escape `</script` sequences (`replace(/<\/script/gi, '<\\/script')`), preventing closing tag breakout in inline script blocks.

---

## 12. DOM Accumulation & Memory Safety

In long-running Single Page Applications (Next.js, Nuxt, SvelteKit), repeatedly appending `<link>` or `<script>` tags can leak memory over time.

Flash Page enforces strict FIFO rolling window caps:
* **Speculation List Rules:** Capped at a maximum of **20 active script nodes**.
* **Link Prefetch Tags:** Capped at a maximum of **25 active link elements**.
* Older nodes are cleanly removed from the DOM tree as newer ones arrive.

---

## 13. Device, Network & Auth Route Safeguards

### Auth, Login, Logout, OAuth & SSO Route Protection
In `src/guards.js`, `src/engines.js`, and `src/sw.js`, Flash Page permanently blocks speculative requests on authentication and destructive routes—even when `allowQueryString: true` and `cartSafeguards: false`—including `/login`, `/signin`, `/sign-in`, `/log-in`, `/logout`, `/signout`, `/oauth`, `/sso`, `/reset-password`, `/forgot-password`, `/admin`, `/wp-admin`, `/wp-login`, `/delete`, `/destroy`, and `/remove`.

### Userinfo `@` Credential-Phishing Guard
In `src/guards.js`, any URL containing embedded credentials (`urlObj.username || urlObj.password`, such as `https://trusted.com@evil.com/`) is immediately rejected even when `allowExternalLinks: true`.

### Device, Battery & Offline Awareness
Flash Page respects user battery life, network state, and cellular data limits:
* **Offline Mode:** If `navigator.onLine === false`, `isEnvironmentEligible()` halts new network preloads until connectivity returns (while `src/sw.js` can still serve cached navigation responses offline).
* **Save-Data Header:** If `navigator.connection.saveData` is `true`, prefetching halts immediately.
* **Slow 2G Networks:** On slow 2G connections, speculative prefetching is suspended to avoid consuming high-latency cellular buffers.
* **Low Battery Guard:** If the device battery level drops below **20%** while actively discharging, prefetching is paused.
* **Low Memory Guard:** On mobile devices with $\le 1\text{ GB}$ of RAM (`navigator.deviceMemory`), speculation is disabled.
