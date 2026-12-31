# DevTools HUD & Telemetry

Flash Page includes a real-time, in-browser **DevTools HUD overlay** and an enterprise **telemetry measurement pipeline** to verify prefetch efficiency, measure Core Web Vitals impact, and export conversion metrics to APM platforms.

---

## 1. In-Browser DevTools HUD Overlay

The Flash Page HUD provides instant visual feedback directly in the browser window without requiring browser extension installations:

```text
┌────────────────────────────────────────────────────────┐
│ ⚡ Flash Page v1.4.0                           [×]     │
├────────────────────────────────────────────────────────┤
│ Engine: Native Speculation Rules (Document)            │
│ Preloaded: 4                                           │
│ Active / Queue: 0 / 0                                  │
│ Server Health: Normal (HTTP 200 OK)                    │
│                                                        │
│ Cyan Glow: Successfully Preloaded / Prerendered Links  │
└────────────────────────────────────────────────────────┘
```

### How to Toggle the HUD:
1. Ensure `hud: true` or `data-flash-hud` is enabled in your configuration.
2. Press **`Ctrl + Shift + F`** on your keyboard (on macOS: `Cmd + Shift + F` or `Ctrl + Shift + F`).
3. You can also toggle the HUD programmatically:
```javascript
import { toggleHUD } from 'flash-page'

// Toggle visibility
toggleHUD()

// Force open or close
toggleHUD(true)
toggleHUD(false)
```

### Visual Link Highlighting:
When active, links that have been successfully preloaded or prerendered highlight with a luminous **cyan outline and glow**:
```css
a[data-flash-highlighted="true"] {
    outline: 2px solid #00f0ff !important;
    box-shadow: 0 0 8px rgba(0, 240, 255, 0.4) !important;
}
```

---

## 2. Navigation Metrics & Telemetry Events

Flash Page tracks the full lifecycle of speculative preloads:
1. When a preload is initiated, it records `{ url, time: Date.now() }` in session storage.
2. When the user navigates, it compares `PerformanceNavigationTiming` timestamps.
3. It detects whether the navigation was served via prerender activation (`document.prerendering === false && nav.activationStart > 0`).
4. It computes the **LCP time saved** in milliseconds.

### Metric Object Schema:
```typescript
interface FlashPageMetric {
    url: string             // Full destination URL
    converted: boolean      // true if link was preloaded before navigation click
    transferSize: number    // Bytes transferred over network (0 if served from cache)
    duration: number        // Total navigation duration in ms
    timestamp: number       // Unix timestamp of navigation event
    wasPrerendered: boolean // true if rendered via Chromium Speculation Rules prerender
    activationStart: number // Delay in ms before prerender page was activated
    lcpSavedMs: number      // Estimated milliseconds saved on Largest Contentful Paint
}
```

### Listening to Custom DOM Events:
```javascript
window.addEventListener('flash:metric', (event) => {
    const { url, converted, wasPrerendered, lcpSavedMs, duration } = event.detail
    
    console.log(`[Flash Page Metric] Navigated to: ${url}`)
    console.log(`  Converted from Preload: ${converted}`)
    console.log(`  Was Prerendered: ${wasPrerendered}`)
    console.log(`  LCP Saved: ${lcpSavedMs}ms (Duration: ${duration}ms)`)
})
```

### Using the `onMetric` Callback:
Both `onMetric` and `onPreload` callbacks are exception-isolated so user callback errors never interrupt preloading or downstream telemetry exporters:
```javascript
import { init } from 'flash-page'

init({
    onMetric: (metric) => {
        // Send to your internal data warehouse
        fetch('/api/metrics', {
            method: 'POST',
            body: JSON.stringify(metric),
            headers: { 'Content-Type': 'application/json' }
        })
    }
})
```

---

## 3. Built-In Analytics Exporters

Flash Page includes built-in telemetry adapters that dispatch metrics automatically to third-party APM and analytics platforms via `analytics`:

### Option A: OpenTelemetry (`analytics: 'otel'`)
When configured with `'otel'`, Flash Page generates standardized OpenTelemetry spans for user navigations:
```javascript
init({ analytics: 'otel' })
```
1. If the global OpenTelemetry Tracer SDK is available (`window.opentelemetry`), it creates a span named `flash.navigation` with attributes:
   * `flash.url`: Destination URL
   * `flash.converted`: Boolean conversion flag
   * `flash.was_prerendered`: Prerender status
   * `flash.lcp_saved_ms`: LCP milliseconds saved
   * `flash.duration_ms`: Navigation duration in milliseconds
   * `flash.transfer_size_bytes`: Bytes transferred
2. If the SDK is not yet mounted, it dispatches a window event `otel:span` with the span payload for downstream collectors.

### Option B: Google Analytics 4 (`analytics: 'ga4'`)
Automatically dispatches a custom GA4 event using global `gtag()`:
```javascript
init({ analytics: 'ga4' })
```
Dispatches event:
```javascript
gtag('event', 'flash_navigation', {
    page_location: metric.url,
    converted: metric.converted,
    was_prerendered: metric.wasPrerendered,
    lcp_saved_ms: metric.lcpSavedMs,
    value: metric.lcpSavedMs
})
```

### Option C: Datadog RUM (`analytics: 'datadog'`)
Dispatches custom actions to Datadog RUM:
```javascript
init({ analytics: 'datadog' })
```
Dispatches action:
```javascript
window.DD_RUM.addAction('flash_navigation', metric)
```

### Option D: Sentry Breadcrumbs (`analytics: 'sentry'`)
Records user navigation speed as Sentry breadcrumbs:
```javascript
init({ analytics: 'sentry' })
```
Records breadcrumb:
```javascript
window.Sentry.addBreadcrumb({
    category: 'flash.navigation',
    message: `Flash navigation: ${metric.url} (prerendered: ${metric.wasPrerendered})`,
    data: metric,
    level: 'info'
})
```

### Option E: Telemetry Beacon URL (`beaconUrl`)
Sends compact JSON payloads via `navigator.sendBeacon` upon navigation without delaying page teardown:
```javascript
init({
    beaconUrl: 'https://telemetry.example.com/api/v1/metrics'
})
```
* **Mixed-Content Protection:** Automatically checks protocol compatibility; never dispatches plaintext `http:` beacons from `https:` origins.

---

## 4. Heatmap & Session Replay Isolation

Prerendering a page in the background can distort session replay recordings (e.g. Hotjar, Microsoft Clarity, FullStory) by creating phantom user sessions.

When `isolateHeatmaps: true` is active (the default), Flash Page automatically coordinates with the browser `prerendering` lifecycle:
1. **Detection:** Detects whether the current document is in a background prerendering state (`document.prerendering === true`).
2. **Pausing:** Automatically calls pause/shutdown on detected third-party vendor SDKs:
   * **Hotjar:** `window.hj.pause()`
   * **Microsoft Clarity:** `window.clarity.pause()`
   * **FullStory:** `window.FS.shutdown()`
3. **Resumption:** Listens for the `prerenderingchange` event and cleanly resumes recording (`window.hj.resume()`, `window.clarity.resume()`, `window.FS.restart()`) as soon as the user activates the tab into the foreground.
