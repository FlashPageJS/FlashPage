# Architecture & Speculation Engines

Flash Page uses a modular, multi-tier execution architecture to deliver instant page loads across all modern browser engines while maintaining strict zero-regressive resource guarantees.

---

## 1. Engine Hierarchy & Progressive Enhancement

When initialized, Flash Page automatically evaluates browser capabilities and activates the most efficient speculation engine available:

```text
                        ┌─────────────────────────────────┐
                        │   Browser Feature Detection     │
                        └────────────────┬────────────────┘
                                         │
        ┌───────────────────┬────────────┴────────────┬───────────────────┐
        ▼                   ▼                         ▼                   ▼
 [Chromium 121+]    [Service Worker]        [Firefox / Standards]  [Safari / WebKit]
        │                   │                         │                   │
Native Speculation   Cache Storage API        <link rel="prefetch"> Low-Priority fetch()
  Document Rules    Streaming Acceleration        as="document"       Cache Warming
```

### Tier 1: Native Speculation Rules (Chrome, Edge, Opera 121+)
In Chromium 121+, Flash Page injects a declarative `<script type="speculationrules">` element into the document head containing native **Document Rules**. This instructs the Chromium rendering engine to handle speculation out-of-process, bypassing the main JavaScript thread entirely during navigation.

Document Rules automatically inherit your exclusion selectors and e-commerce cart safeguards:
```json
{
  "prefetch": [
    {
      "source": "document",
      "where": {
        "and": [
          { "href_matches": "/*" },
          {
            "not": {
              "selector_matches": [
                "[data-no-flash]",
                "[download]",
                "[rel~=\"nofollow\"]",
                "[href*=\"/login\"]",
                "[href*=\"/logout\"]",
                "[href*=\"/cart\"]",
                "[href*=\"/checkout\"]"
              ]
            }
          }
        ]
      },
      "eagerness": "moderate"
    }
  ]
}
```

When specific user gestures occur (hover, touch, or trajectory targeting), Flash Page dynamically injects on-demand **List Rules** for target URLs. Injected list rule scripts are automatically tracked in a rolling window capped at 20 elements to prevent DOM bloat in long-lived Single Page Applications.

### Tier 2: Service Worker Companion Acceleration
When `serviceWorker: true` is configured, Flash Page coordinates with its companion Service Worker (`src/sw.js` / `flashpage.sw.js`):
1. **Prefetch Interception:** Prefetch requests flagged with `Purpose: prefetch` are intercepted, streamed into the Cache Storage API (`flash-page-cache-v1`), and given an `X-Flash-Cached-At` timestamp header.
2. **Instant Navigation Delivery:** When the user completes navigation (`request.mode === 'navigate'`), the service worker responds instantly from cache while performing stale-while-revalidate background refresh.
3. **Sensitive Route Immunity:** The service worker evaluates `isSensitivePath()` and respects RFC 9111 `Cache-Control: no-store` and `private` directives, ensuring authenticated user data is never cached.

### Tier 3: Edge & CDN Middleware Injection
For enterprise deployments, speculation rules can be pre-injected before HTML reaches the browser client:
* **Cloudflare Worker:** Uses streaming `HTMLRewriter` to inject `<script type="speculationrules">` tags into `<head>` while serving the standard HTTP `Speculation-Rules` response header.
* **Vercel / Next.js Middleware:** Injects the standard `Speculation-Rules: "/speculationrules.json"` response header and dynamically switches between `eager` and `conservative` speculation profiles based on authentication session cookies.

### Tier 4: Standard Link Prefetch (Mozilla Firefox & Standards)
For browsers that support document prefetching via link tags (Firefox, older Chrome), Flash Page dynamically creates and appends:
```html
<link rel="prefetch" href="/pricing" as="document" fetchpriority="low">
```
Active link nodes are monitored in a rolling FIFO array capped at 25 elements, automatically recycling older tags to keep DOM tree overhead minimal.

### Tier 5: Safari / WebKit Cache Warming
Apple Safari and iOS WebKit do not support `<link rel="prefetch">` for documents. Flash Page provides an automated fallback (`safariFallback: true`) that issues a low-priority background `fetch()` with same-origin credentials:
```javascript
fetch(url, {
    priority: 'low',
    credentials: 'same-origin',
    headers: { 'Purpose': 'prefetch' }
})
```
This primes the Safari HTTP disk cache so that when the user clicks the link, the HTML document is served directly from local cache.

---

## 2. Cross-Origin Private Prefetch Proxy

When prefetching external or cross-origin URLs, browsers traditionally leak the user's IP address and cookies to third-party domains before user interaction.

When `crossOriginProxy: true` is enabled alongside `allowExternalLinks: true`, Flash Page attaches Chromium's W3C privacy condition to cross-origin speculation rules:
```json
{
  "source": "list",
  "urls": ["https://external-store.com/item"],
  "requires": ["anonymous-client-ip-when-cross-origin"]
}
```
* **IP Anonymization:** Chromium routes speculative prefetch requests through Google's privacy proxy network, hiding the user's IP address from external servers.
* **Partitioned State:** Third-party credentials, cookies, and local state are completely isolated until the user explicitly commits navigation.

---

## 3. Input Subsystem & Physics Engine

```text
User Actions ──► [Pointer Events] ──► [Intent Cone Physics] ──► [Priority Queue]
                 (pointerover / down) (velocity vector + angle)  (High / Auto / Low)
```

1. **Unified Pointer Events:** Flash Page uses `pointerover` and `pointerdown` rather than legacy mouse or touch events. This automatically handles touchscreens, stylus pens, and mice with hardware accuracy (`event.pointerType`).
2. **Intent Cone Physics:** Throttled to ~40Hz (`dt >= 25ms`), Flash Page computes cursor velocity `(vx, vy)` and projects `120px` ahead. When `intentCone: true`, it expands the projection into a 3-point cone (center plus two perpendicular offsets at `spread = 25px`) and inspects `document.elementFromPoint(x, y)` to preload target anchors before hover begins.
3. **Infinite Feeds & Dynamic SPAs:** A built-in `MutationObserver` watches `document.body` for newly added DOM nodes (such as client-side route changes, infinite scroll feeds, or modal dialogs), binding listeners instantly without requiring manual re-initialization.

---

## 4. Concurrency Control & Priority Queue

To prevent network congestion or contention with critical user assets (images, fonts, API calls), all speculative requests flow through the **Priority Queue**:

* **High Priority Queue:** Pointer interactions (`pointerdown` and intentional hover) jump directly to the head of the queue.
* **Auto Priority Queue:** Viewport preloads and general intent triggers.
* **Low Priority Queue:** Markov AI predictions and subresource warming.

Active in-flight requests are capped at `maxConcurrent: 3` (or scaled dynamically from 1 to 6 connections via `adaptiveConcurrency` depending on network conditions). If the server signals backpressure (429/503), the queue halts immediately and discards pending items.

---

## 5. Teardown & Lifecycle Cleanup

When `destroy()` is called:
* All event listeners on `window` and `document` are removed.
* Active `AbortController` signals terminate in-flight event processing.
* The `MutationObserver` and `IntersectionObserver` instances disconnect.
* Injected Speculation Rules and `<link>` elements are flushed from `document.head`.
* The priority queue and active link node arrays are cleared.
