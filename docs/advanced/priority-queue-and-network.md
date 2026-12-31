# Priority Queue & Network Scaling

Flash Page includes a multi-tiered priority queue and dynamic network concurrency engine designed to maximize preload hit rates while strictly eliminating network congestion and main-thread contention.

---

## 1. Prioritized Queue Architecture

Standard browser prefetch implementations treat all background requests uniformly. Flash Page categorizes all speculative actions into three distinct priority lanes:

```text
               ┌────────────────────────────────────────────────────────┐
               │              Flash Page Priority Queue                 │
               └────────────────────────────────────────────────────────┘
                                           │
         ┌─────────────────────────────────┼─────────────────────────────┐
         ▼                                 ▼                             ▼
   [High Priority]                  [Auto Priority]               [Low Priority]
         │                                 │                             │
 • pointerdown gesture              • Standard 65ms hover         • Markov AI predictions
 • Explicit intentional hover       • Viewport scroll links       • Subresource asset warming
 • data-flash-priority="high"       • Intent cone velocity        • Background idle tasks
```

### Queue Preemption Logic:
Whenever an active user interaction occurs (e.g. cursor moves over an anchor or fingers touch the screen), that request is classified as **High Priority**. It immediately bypasses pending low-priority background tasks, ensuring that real-time human intent always takes precedence.

---

## 2. Adaptive Concurrency Scaling

By default, Flash Page caps simultaneous in-flight speculative requests to `maxConcurrent: 3`. When `adaptiveConcurrency: true` is enabled, Flash Page actively inspects the browser's **Network Information API** (`navigator.connection`) and dynamically adjusts concurrency limits:

| Connection Profile | Round-Trip Time (RTT) | Downlink Bandwidth | Dynamic Concurrency Limit |
| :--- | :---: | :---: | :---: |
| **Fast (Fiber / 5G / Fast 4G)** | `> 0ms` and `< 50ms` | `>= 10 Mbps` | `min(6, max(maxConcurrent, maxConcurrent * 2))` |
| **Moderate (Standard 4G / 3G)** | `50ms - 250ms` | `1.5 - 10 Mbps` | `maxConcurrent` (default `3`) |
| **Slow / High Latency** | `> 250ms` | `< 1.5 Mbps` | `1` Connection |
| **2G / Save-Data / Offline** | Any | `effectiveType` includes `2g` | **Halted** (via `isEnvironmentEligible()`) |

```javascript
import { init } from 'flash-page'

init({
    adaptiveConcurrency: true,
    maxConcurrent: 4 // Acts as upper ceiling
})
```

---

## 3. Subresource Preconnect 2.0

When an HTML document is speculatively pre-fetched, Flash Page's HTML tokenizer quickly parses critical external asset origins referenced within `<link>` tags:
* Google Web Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`)
* Public CDNs (`cdnjs.cloudflare.com`, `cdn.jsdelivr.net`)
* Asset CDNs and image hostnames

Flash Page immediately establishes early socket handshakes by injecting:
```html
<link rel="preconnect" href="https://fonts.googleapis.com" crossorigin>
<link rel="dns-prefetch" href="https://fonts.googleapis.com">
```

### Safety & Socket Protection:
1. **Protocol Isolation**: Only `http:` and `https:` origins are accepted. Potentially malicious schemes (`javascript:`, `data:`, `file:`) are strictly rejected.
2. **Connection Cap**: Preconnected origins are capped at **20 unique origins** per page to prevent browser socket exhaustion and ephemeral port exhaustion.
3. **Deduplication**: Active origins are cached in an internal Set so duplicate tags are never appended.

---

## 4. ES Module Warming (`modulepreload`)

Modern Vite, Next.js, Astro, and Shopify Hydrogen storefronts rely on ES module entrypoints for hydration. When `modulepreload: true` is enabled:

1. **Discovery (`extractModulePreloads`):** Flash Page scans the first 256 KB (`<head>`) of prefetched HTML for `<link rel="modulepreload" href="...">` and `<script type="module" src="...">`.
2. **Self-Exclusion:** Automatically skips Flash Page's own script bundles (`flashpage*.js`).
3. **Safety & Bounds:** Strips dangerous URI schemes (`javascript:`, `data:`, `vbscript:`, `file:`), blocks mixed-content `http:` loads on `https:` pages, and caps warming at **4 modules per page**.
4. **Prioritized Fetching:** Warms same-origin modules with `mode: 'cors'`, `credentials: 'same-origin'`, and `priority: 'low'`, and passes external module CDN origins to `preconnectOrigins()` when `preconnectCdn: true`.
