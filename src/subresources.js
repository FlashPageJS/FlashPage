/*! Flash Page: Subresource & Critical Asset Pre-warming */

import { getConfig } from './config.js'

let _preconnectedOrigins = new Set()

export function getPreconnectedOrigins() {
    return new Set(_preconnectedOrigins)
}

export function resetSubresources() {
    _preconnectedOrigins.clear()
    if (typeof document !== 'undefined') {
        const injected = document.querySelectorAll('link[data-flash-preconnect], link[data-flash-dns]')
        injected.forEach(el => {
            if (el.parentNode) el.parentNode.removeChild(el)
        })
    }
}

function isSafeAssetUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false
    const trimmed = rawUrl.trim()
    if (!trimmed || trimmed.startsWith('\\') || trimmed.startsWith('/\\') || trimmed.startsWith('\\/')) return false
    const stripped = trimmed.toLowerCase().replace(/[\x00-\x20\s]/g, '')
    if (stripped.startsWith('javascript:') || stripped.startsWith('data:') || stripped.startsWith('vbscript:') || stripped.startsWith('file:')) {
        return false
    }
    return true
}

export function extractSubresources(htmlText) {
    if (!htmlText || typeof htmlText !== 'string') return []
    const headChunk = htmlText.length > 262144 ? htmlText.slice(0, 262144) : htmlText
    const subresources = []

    // Extract <link ...> tags and check for rel="stylesheet" or as="font" regardless of attribute order
    const linkMatches = headChunk.matchAll(/<link\b([^>]+)>/gi)
    for (const m of linkMatches) {
        const attrs = m[1]
        const isStylesheet = /\brel\s*=\s*(?:["']stylesheet["']|stylesheet\b)/i.test(attrs)
        const isFont = /\bas\s*=\s*(?:["']font["']|font\b)/i.test(attrs)

        if (isStylesheet || isFont) {
            const hrefMatch = attrs.match(/\bhref\s*=\s*(?:["']([^"']+)["']|([^\s>]+))/i)
            const hrefVal = hrefMatch ? (hrefMatch[1] || hrefMatch[2]) : null
            if (hrefVal && isSafeAssetUrl(hrefVal)) {
                subresources.push(hrefVal)
            }
        }
    }

    return subresources.slice(0, 4)
}

export function extractExternalOrigins(htmlText, includeModules = false) {
    if (!htmlText || typeof htmlText !== 'string') return []
    const assets = includeModules
        ? [...extractSubresources(htmlText), ...extractModulePreloads(htmlText)]
        : extractSubresources(htmlText)
    const origins = new Set()
    const loc = typeof location !== 'undefined' ? location : null

    for (const assetUrl of assets) {
        try {
            const parsed = new URL(assetUrl, loc ? loc.href : undefined)
            if (['http:', 'https:'].includes(parsed.protocol)) {
                if (!loc || parsed.origin !== loc.origin) {
                    origins.add(parsed.origin)
                }
            }
        } catch {}
    }

    return Array.from(origins).slice(0, 4)
}

export function preconnectOrigins(origins) {
    if (typeof document === 'undefined' || !Array.isArray(origins)) return
    const target = document.head || document.documentElement
    if (!target) return

    for (const rawOrigin of origins) {
        if (!rawOrigin || typeof rawOrigin !== 'string') continue
        let safeOrigin
        try {
            const parsed = new URL(rawOrigin)
            if (!['http:', 'https:'].includes(parsed.protocol)) continue
            safeOrigin = parsed.origin
        } catch {
            continue
        }

        if (_preconnectedOrigins.has(safeOrigin)) continue
        if (_preconnectedOrigins.size >= 20) break
        _preconnectedOrigins.add(safeOrigin)

        try {
            const linkPreconnect = document.createElement('link')
            linkPreconnect.rel = 'preconnect'
            linkPreconnect.href = safeOrigin
            linkPreconnect.crossOrigin = ''
            linkPreconnect.setAttribute('data-flash-preconnect', '')
            target.appendChild(linkPreconnect)

            const linkDns = document.createElement('link')
            linkDns.rel = 'dns-prefetch'
            linkDns.href = safeOrigin
            linkDns.setAttribute('data-flash-dns', '')
            target.appendChild(linkDns)
        } catch {}
    }
}

export function extractModulePreloads(htmlText) {
    if (!htmlText || typeof htmlText !== 'string') return []
    const headChunk = htmlText.length > 262144 ? htmlText.slice(0, 262144) : htmlText
    const modules = []
    const seen = new Set()

    const linkMatches = headChunk.matchAll(/<link\b([^>]+)>/gi)
    for (const m of linkMatches) {
        const attrs = m[1]
        if (/\brel\s*=\s*(?:["']modulepreload["']|modulepreload\b)/i.test(attrs)) {
            const hrefMatch = attrs.match(/\bhref\s*=\s*(?:["']([^"']+)["']|([^\s>]+))/i)
            const hrefVal = hrefMatch ? (hrefMatch[1] || hrefMatch[2]) : null
            if (hrefVal && isSafeAssetUrl(hrefVal) && !seen.has(hrefVal) && !/flashpage(\.lite)?(\.min)?\.js/i.test(hrefVal)) {
                seen.add(hrefVal)
                modules.push(hrefVal)
            }
        }
    }

    const scriptMatches = headChunk.matchAll(/<script\b([^>]+)>/gi)
    for (const m of scriptMatches) {
        const attrs = m[1]
        if (/\btype\s*=\s*(?:["']module["']|module\b)/i.test(attrs)) {
            const srcMatch = attrs.match(/\bsrc\s*=\s*(?:["']([^"']+)["']|([^\s>]+))/i)
            const srcVal = srcMatch ? (srcMatch[1] || srcMatch[2]) : null
            if (srcVal && isSafeAssetUrl(srcVal) && !seen.has(srcVal) && !/flashpage(\.lite)?(\.min)?\.js/i.test(srcVal)) {
                seen.add(srcVal)
                modules.push(srcVal)
            }
        }
    }

    return modules.slice(0, 4)
}

export function prewarmSubresources(htmlText, config = getConfig()) {
    const loc = typeof location !== 'undefined' ? location : null

    if (config.subresources) {
        const assets = extractSubresources(htmlText)
        assets.forEach((assetUrl) => {
            try {
                const parsed = new URL(assetUrl, loc ? loc.href : undefined)
                if (['http:', 'https:'].includes(parsed.protocol) && typeof fetch === 'function') {
                    if (!(loc && loc.protocol === 'https:' && parsed.protocol === 'http:')) {
                        fetch(parsed.href, { priority: 'low', mode: 'no-cors' }).catch(() => {})
                    }
                }
            } catch {}
        })
    }

    if (config.modulepreload) {
        const modules = extractModulePreloads(htmlText)
        modules.forEach((modUrl) => {
            try {
                const parsed = new URL(modUrl, loc ? loc.href : undefined)
                if (['http:', 'https:'].includes(parsed.protocol) && typeof fetch === 'function') {
                    if (!(loc && loc.protocol === 'https:' && parsed.protocol === 'http:')) {
                        const isSameOrigin = loc && parsed.origin === loc.origin
                        fetch(parsed.href, {
                            priority: 'low',
                            mode: isSameOrigin ? 'cors' : 'no-cors',
                            credentials: isSameOrigin ? 'same-origin' : 'omit'
                        }).catch(() => {})
                    }
                }
            } catch {}
        })
    }

    if (config.preconnectCdn) {
        const origins = extractExternalOrigins(htmlText, Boolean(config.modulepreload))
        if (origins.length > 0) {
            preconnectOrigins(origins)
        }
    }
}
