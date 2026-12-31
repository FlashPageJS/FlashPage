/*!
 * Flash Page Service Worker Companion v1.3.0
 * Instant Navigation & Subresource Cache Acceleration
 * Copyright (C) 2026 Flash Page Contributors
 * Licensed under the GNU General Public License v3.0 (GPL-3.0-or-later)
 */

const CACHE_NAME = 'flash-page-cache-v1'
const MAX_ENTRIES = 50
const TTL_MS = 60 * 60 * 1000 // 1 hour

function safeDecode(str) {
    if (!str || typeof str !== 'string') return ''
    let decoded = str
    for (let i = 0; i < 2; i++) {
        try {
            const next = decodeURIComponent(decoded)
            if (next === decoded) break
            decoded = next
        } catch {
            break
        }
    }
    return decoded
}

function isSensitivePath(url) {
    const path = safeDecode(url.pathname || '').toLowerCase()
    if (/(^|\/)(cart|checkout|basket|bag|shopping-cart|account|my-account|customer\/account|billing|payment|login|signin|sign-in|log-in|logout|signout|sign-out|log-out|oauth|sso|reset-password|forgot-password|admin|wp-admin|wp-login|delete|destroy|remove)(\/|$|\.)/i.test(path)) {
        return true
    }
    if (url.search) {
        const search = safeDecode(url.search).toLowerCase()
        if (/[?&](action|act|do|op)=(logout|signout|delete|destroy|remove)(&|$)/i.test(search)) {
            return true
        }
        if (/[?&](add-to-cart|wc-ajax|empty-cart|cart_action|cart-action|remove_item|undo_item)(=|&|$)/i.test(search)) {
            return true
        }
    }
    return false
}

self.addEventListener('install', (event) => {
    self.skipWaiting()
})

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.filter((k) => k.startsWith('flash-page-') && k !== CACHE_NAME)
                    .map((k) => caches.delete(k))
            )
        }).then(() => self.clients.claim())
    )
})

function isCacheableResponse(response) {
    if (!response || response.status !== 200) return false
    const cc = (response.headers.get('Cache-Control') || '').toLowerCase()
    return !cc.includes('no-store') && !cc.includes('private')
}

async function cacheResponseWithTimestamp(cache, request, response) {
    try {
        const cloned = response.clone()
        const headers = new Headers(cloned.headers)
        headers.set('X-Flash-Cached-At', String(Date.now()))
        const body = await cloned.blob()
        const customResponse = new Response(body, {
            status: cloned.status,
            statusText: cloned.statusText,
            headers: headers,
        })
        await cache.put(request, customResponse)
        await trimCache()
    } catch {}
}

self.addEventListener('fetch', (event) => {
    const request = event.request
    if (request.method !== 'GET') return

    const url = new URL(request.url)

    // Only handle http and https requests on same-origin
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== self.location.origin) {
        return
    }

    // Never cache sensitive checkout, auth, or mutation routes
    if (isSensitivePath(url)) {
        return
    }

    const isPrefetch = request.headers.get('Purpose') === 'prefetch' ||
        request.headers.get('Sec-Purpose') === 'prefetch'
    const isNavigation = request.mode === 'navigate'

    if (isPrefetch) {
        event.respondWith(
            fetch(request).then((response) => {
                if (isCacheableResponse(response)) {
                    const responseCopy = response.clone()
                    caches.open(CACHE_NAME).then((cache) => {
                        cacheResponseWithTimestamp(cache, request, responseCopy)
                    })
                }
                return response
            }).catch(() => new Response('', { status: 504 }))
        )
    } else if (isNavigation) {
        event.respondWith(
            caches.open(CACHE_NAME).then(async (cache) => {
                const cached = await cache.match(request)
                if (cached) {
                    const cachedAt = Number(cached.headers.get('X-Flash-Cached-At') || 0)
                    const isExpired = Date.now() - cachedAt > TTL_MS

                    if (!isExpired) {
                        // Background refresh (stale-while-revalidate)
                        fetch(request).then((fresh) => {
                            if (isCacheableResponse(fresh)) {
                                cacheResponseWithTimestamp(cache, request, fresh)
                            }
                        }).catch(() => {})
                        return cached
                    }
                }
                return fetch(request).catch(() => cached || new Response('', { status: 504 }))
            }).catch(() => fetch(request))
        )
    }
})

self.addEventListener('message', (event) => {
    const data = event.data
    if (!data || typeof data !== 'object') return

    if (data.type === 'FLASH_PRELOAD' && Array.isArray(data.urls)) {
        caches.open(CACHE_NAME).then((cache) => {
            data.urls.forEach((u) => {
                try {
                    if (typeof u !== 'string' || !u.trim()) return
                    const parsed = new URL(u, self.location.origin)
                    if (parsed.origin !== self.location.origin || !['http:', 'https:'].includes(parsed.protocol)) {
                        return
                    }
                    if (isSensitivePath(parsed)) return

                    const req = new Request(parsed.href, { headers: { 'Purpose': 'prefetch' } })
                    fetch(req).then((res) => {
                        if (isCacheableResponse(res)) {
                            cacheResponseWithTimestamp(cache, req, res)
                        }
                    }).catch(() => {})
                } catch {}
            })
        })
    } else if (data.type === 'FLASH_CLEAR_CACHE') {
        caches.delete(CACHE_NAME).then(() => {
            if (event.source) {
                event.source.postMessage({ type: 'FLASH_CACHE_CLEARED' })
            }
        })
    }
})

async function trimCache() {
    try {
        const cache = await caches.open(CACHE_NAME)
        const keys = await cache.keys()
        if (keys.length > MAX_ENTRIES) {
            const excess = keys.length - MAX_ENTRIES
            for (let i = 0; i < excess; i++) {
                await cache.delete(keys[i])
            }
        }
    } catch {}
}
