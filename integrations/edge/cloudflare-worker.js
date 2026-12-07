/**
 * Flash Page Cloudflare Worker: Edge Speculation Rules & Preload Acceleration
 * 
 * Injects W3C Speculation Rules directly at the Cloudflare Edge using:
 * 1. Speculation-Rules HTTP Response Header
 * 2. Streaming HTMLRewriter injection before </head>
 * 
 * Provides instant zero-client-JS browser speculation before HTML hydration.
 * Compatible with Cloudflare Workers, Cloudflare Pages Functions, and Enterprise Edge.
 */

export default {
    async fetch(request, env, ctx) {
        // Only process GET requests for HTML documents
        if (request.method !== 'GET') {
            return fetch(request)
        }

        const url = new URL(request.url)
        const acceptHeader = request.headers.get('accept') || ''

        // Pass through static assets and API routes
        if (!acceptHeader.includes('text/html') && !url.pathname.endsWith('/') && url.pathname.includes('.')) {
            return fetch(request)
        }

        // Fetch origin response
        const response = await fetch(request)
        const contentType = response.headers.get('content-type') || ''

        if (!contentType.includes('text/html') || response.status !== 200) {
            return response
        }

        // 1. Build Speculation Rules for Edge Delivery
        const speculationRules = {
            prefetch: [
                {
                    source: 'document',
                    where: {
                        and: [
                            { href_matches: '/*' },
                            {
                                not: {
                                    selector_matches: [
                                        '[data-no-flash]',
                                        '[data-no-instant]',
                                        '[download]',
                                        '[rel~="nofollow"]',
                                        '[data-method]',
                                        '[data-turbo-method]',
                                        '[hx-post]',
                                        '[hx-delete]',
                                        '[hx-put]',
                                        '[hx-patch]',
                                        '[href*="/cart"]',
                                        '[href*="/checkout"]',
                                        '[href*="/basket"]',
                                        '[href*="/my-account"]',
                                        '[href*="/login"]',
                                        '[href*="/logout"]',
                                        '[href*="/admin"]',
                                        '[href*="action=delete"]',
                                        '[href*="add-to-cart="]'
                                    ].join(', ')
                                }
                            }
                        ]
                    },
                    eagerness: 'moderate'
                }
            ]
        }

        const jsonRules = JSON.stringify(speculationRules)

        // 2. Clone response and set HTTP Speculation-Rules header (RFC specification)
        const newHeaders = new Headers(response.headers)
        newHeaders.set('Speculation-Rules', `"/speculationrules.json"`)

        // 3. Inject Speculation Rules via streaming HTMLRewriter
        const safeJsonRules = jsonRules.replace(/<\/script/gi, '<\\/script')
        return new HTMLRewriter()
            .on('head', {
                element(head) {
                    head.append(
                        `<script type="speculationrules" data-flash-edge="cloudflare">${safeJsonRules}</script>`,
                        { html: true }
                    )
                }
            })
            .transform(new Response(response.body, {
                status: response.status,
                statusText: response.statusText,
                headers: newHeaders
            }))
    }
}
