# Flash Page Edge & CDN Middleware

Flash Page v1.3.0 brings speculation rules directly to the edge. By injecting speculation rules at the CDN edge (Cloudflare Workers, Vercel Edge Middleware, Netlify Edge Functions), browsers begin prefetching high-intent routes before client JavaScript even downloads.

---

## 1. Cloudflare Worker ([`cloudflare-worker.js`](file:///Users/amitdudhat/Documents/JS%20Project/git%20project/FlashPage/integrations/edge/cloudflare-worker.js))

The Cloudflare Worker intercepts HTML document responses and applies two layers of edge acceleration:

1. **HTTP Response Header Delivery:** Sets `Speculation-Rules: "/speculationrules.json"` following the W3C Speculation Rules specification.
2. **HTMLRewriter Streaming Injection:** Appends a `<script type="speculationrules">` block directly before `</head>` on HTML responses with zero origin delay and streaming performance.

### Quick Deployment

Deploy with `wrangler`:

```bash
wrangler deploy integrations/edge/cloudflare-worker.js --name flash-page-edge
```

---

## 2. Next.js & Vercel Edge Middleware ([`vercel-middleware.js`](file:///Users/amitdudhat/Documents/JS%20Project/git%20project/FlashPage/integrations/edge/vercel-middleware.js))

The Vercel Edge Middleware runs globally across 300+ edge locations. It inspects incoming requests, detects whether the visitor is an anonymous guest or authenticated customer, and dynamically serves the appropriate speculation profile.

### Next.js Integration (`middleware.js` or `middleware.ts`)

```javascript
import { NextResponse } from 'next/server'
import { flashPageEdgeMiddleware } from './integrations/edge/vercel-middleware.js'

export function middleware(request) {
    const headers = flashPageEdgeMiddleware(request)
    const response = NextResponse.next()

    if (headers) {
        headers.forEach((value, key) => {
            response.headers.set(key, value)
        })
    }

    return response
}

export const config = {
    matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
}
```

---

## 3. Advantages of Edge Speculation

- **Zero JavaScript Overhead:** Browsers initiate prefetching before any client bundle downloads.
- **Dynamic Personalization:** Edge workers adapt speculation intensity according to cookies, geo-location, or device tier.
- **Cart & Auth Protection:** Built-in pattern guards prevent edge speculation of checkout, authentication, or mutation routes.
