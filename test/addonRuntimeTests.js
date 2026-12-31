import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import edgeMiddleware, { flashPageEdgeMiddleware } from '../integrations/edge/vercel-middleware.js'
import cfWorker from '../integrations/edge/cloudflare-worker.js'

console.log('🧪 Starting Addon Runtime Test Suite (Edge & Shopify)...')

// 1. Vercel / Next.js Edge Middleware Runtime Tests
const makeVercelReq = (pathname, accept = 'text/html', cookies = {}) => ({
    url: `https://example.com${pathname}`,
    nextUrl: { pathname },
    headers: new Headers({ accept }),
    cookies: { has: (k) => Boolean(cookies[k]) }
})

assert.equal(flashPageEdgeMiddleware(makeVercelReq('/_next/static/chunk.js')), null, 'Vercel middleware must skip /_next')
assert.equal(flashPageEdgeMiddleware(makeVercelReq('/api/users')), null, 'Vercel middleware must skip /api')
assert.equal(flashPageEdgeMiddleware(makeVercelReq('/logo.png')), null, 'Vercel middleware must skip static files')
assert.equal(flashPageEdgeMiddleware(makeVercelReq('/about', 'application/json')), null, 'Vercel middleware must skip non-HTML')

const guestHeaders = edgeMiddleware(makeVercelReq('/products'))
assert.equal(guestHeaders.get('Speculation-Rules'), '"/speculationrules.json"')
assert.equal(guestHeaders.get('X-Flash-Speculation-Profile'), 'eager', 'Guest user should receive eager profile')

const authHeaders = edgeMiddleware(makeVercelReq('/dashboard', 'text/html', { session: 'abc' }))
assert.equal(authHeaders.get('X-Flash-Speculation-Profile'), 'conservative', 'Authenticated user should receive conservative profile')
console.log('  ✓ Vercel / Next.js Edge Middleware runtime verified')

// 2. Cloudflare Worker Runtime Tests
let appendedHtml = ''
globalThis.HTMLRewriter = class {
    on(selector, handlers) {
        this._selector = selector
        this._handlers = handlers
        return this
    }
    transform(res) {
        if (this._handlers && typeof this._handlers.element === 'function') {
            this._handlers.element({
                append: (html) => { appendedHtml = html }
            })
        }
        return res
    }
}

const origFetch = globalThis.fetch
try {
    globalThis.fetch = async (req) => new Response('<html><head></head><body>Hello</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' }
    })

    const postRes = await cfWorker.fetch(new Request('https://example.com/submit', { method: 'POST' }))
    assert.equal(postRes.status, 200)
    assert.equal(appendedHtml, '', 'Cloudflare Worker must not inject rules on POST')

    const htmlRes = await cfWorker.fetch(new Request('https://example.com/shop', {
        method: 'GET',
        headers: { accept: 'text/html' }
    }))
    assert.equal(htmlRes.headers.get('Speculation-Rules'), '"/speculationrules.json"')
    assert.ok(appendedHtml.includes('<script type="speculationrules" data-flash-edge="cloudflare">'), 'Cloudflare Worker must inject Speculation Rules into <head>')
    assert.ok(appendedHtml.includes('[hx-put], [hx-patch]'), 'Cloudflare Worker must include hx-put and hx-patch exclusions')
    assert.ok(appendedHtml.includes('/login'), 'Cloudflare Worker must include /login exclusion')
} finally {
    globalThis.fetch = origFetch
    delete globalThis.HTMLRewriter
}
console.log('  ✓ Cloudflare Worker runtime verified')

// 3. Shopify Liquid App Embed Inline Filter Runtime Tests
const liquidContent = fs.readFileSync(new URL('../integrations/shopify/blocks/flash-page.liquid', import.meta.url), 'utf8')
const scriptMatch = liquidContent.match(/<script>\s*\/\/ Extended Shopify Runtime Guards[\s\S]*?<\/script>/)
assert.ok(scriptMatch, 'Shopify Liquid block must contain inline filter script')

const jsCode = scriptMatch[0]
    .replace(/^<script>/, '')
    .replace(/<\/script>$/, '')
    .replace('{{ block.settings.custom_exclusions | json }}', JSON.stringify('/gift-card, /wholesale'))

const sandbox = { window: {} }
vm.runInNewContext(jsCode, sandbox)
const shopifyFilter = sandbox.window.flashPageConfig.filter
assert.equal(typeof shopifyFilter, 'function', 'Shopify inline script must define window.flashPageConfig.filter')

const dummyAnchor = { hasAttribute: () => false, classList: { contains: () => false } }
assert.equal(shopifyFilter(new URL('https://store.myshopify.com/products/toy-shopping-cart'), dummyAnchor), true, 'Product handle containing "cart" must NOT false-positive')
assert.equal(shopifyFilter(new URL('https://store.myshopify.com/cart'), dummyAnchor), false, 'Shopify /cart must be blocked')
assert.equal(shopifyFilter(new URL('https://store.myshopify.com/checkout'), dummyAnchor), false, 'Shopify /checkout must be blocked')
assert.equal(shopifyFilter(new URL('https://store.myshopify.com/account/login'), dummyAnchor), false, 'Shopify /account must be blocked')
assert.equal(shopifyFilter(new URL('https://store.myshopify.com/cart/add.js'), dummyAnchor), false, 'Shopify /cart/add.js must be blocked')
assert.equal(shopifyFilter(new URL('https://store.myshopify.com/gift-card'), dummyAnchor), false, 'Shopify custom_exclusions (/gift-card) must be blocked')
assert.equal(shopifyFilter(new URL('https://store.myshopify.com/products/shoe'), {
    hasAttribute: (a) => a === 'data-cart-action',
    classList: { contains: () => false }
}), false, 'Shopify data-cart-action button must be blocked')
console.log('  ✓ Shopify App Embed inline filter runtime verified')

console.log('\n✅ ALL ADDON RUNTIME TESTS PASSED!')
