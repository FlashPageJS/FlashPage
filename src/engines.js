/*! Flash Page: Preload & Speculation Engines */

import { getConfig, logDebug, setBackpressure } from './config.js'

let _speculationMode = 'none' // 'document-rules' | 'speculation-list' | 'link' | 'fetch'
let _activeLinkNodes = []
let _activeRuleNodes = []

export function getEngine() {
    return _speculationMode
}

export function resetEngine() {
    _speculationMode = 'none'
    _activeLinkNodes = []
    _activeRuleNodes = []
    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
        const injectedRules = document.querySelectorAll('script[data-flash-rules]')
        injectedRules.forEach(el => {
            if (el.parentNode) el.parentNode.removeChild(el)
        })
        const injectedLinks = document.querySelectorAll('link[data-flash-link]')
        injectedLinks.forEach(el => {
            if (el.parentNode) el.parentNode.removeChild(el)
        })
    }
}

export function setupEngine() {
    const config = getConfig()

    const supportsSpeculationRules = typeof HTMLScriptElement !== 'undefined' &&
        HTMLScriptElement.supports &&
        HTMLScriptElement.supports('speculationrules')

    const supportsPrefetchRel = typeof document !== 'undefined' &&
        typeof document.createElement === 'function' &&
        document.createElement('link').relList &&
        document.createElement('link').relList.supports &&
        document.createElement('link').relList.supports('prefetch')

    if (supportsSpeculationRules && config.specrules !== 'no') {
        const injected = setupDocumentSpeculationRules()
        if (injected) {
            _speculationMode = 'document-rules'
            return _speculationMode
        }
        _speculationMode = 'speculation-list'
    } else if (supportsPrefetchRel) {
        _speculationMode = 'link'
    } else if (config.safariFallback && typeof fetch === 'function') {
        _speculationMode = 'fetch'
    } else {
        _speculationMode = 'none'
    }

    return _speculationMode
}

export function setupDocumentSpeculationRules() {
    try {
        const config = getConfig()
        const script = document.createElement('script')
        script.type = 'speculationrules'
        script.setAttribute('data-flash-rules', '')
        if (config.nonce) {
            const sanitizedNonce = String(config.nonce).replace(/["'<>]/g, '')
            script.nonce = sanitizedNonce
            script.setAttribute('nonce', sanitizedNonce)
        }

        const action = config.specrules === 'prerender' ? 'prerender' : 'prefetch'
        const eagerness = config.intensity === 'mousedown' || config.intensity === 'mousedown-only'
            ? 'conservative'
            : 'moderate'

        const rulesList = [
            {
                source: 'document',
                where: {
                    and: [
                        { href_matches: '/*' },
                        ...(config.whitelist ? [{ selector_matches: '[data-flash], [data-instant]' }] : []),
                        {
                            not: {
                                selector_matches: [
                                    '[data-no-flash]',
                                    '[data-no-instant]',
                                    '[download]',
                                    '[target="_blank"]',
                                    '[rel~="nofollow"]',
                                    '[data-method]',
                                    '[data-turbo-method]',
                                    '[hx-post]',
                                    '[hx-delete]',
                                    '[hx-put]',
                                    '[hx-patch]',
                                    '[href*="/logout"]',
                                    '[href*="/signout"]',
                                    '[href*="/delete"]',
                                    '[href*="/destroy"]',
                                    '[href*="/remove"]',
                                    '[href*="action=delete"]',
                                    '[href*="action=logout"]',
                                    '[href*="do=delete"]',
                                    '[href*="do=logout"]',
                                    ...(config.cartSafeguards ? [
                                        '[href*="/cart"]',
                                        '[href*="/checkout"]',
                                        '[href*="/basket"]',
                                        '[href*="/my-account"]',
                                        '[href*="add-to-cart="]',
                                        '[data-cart-action]',
                                        '[data-add-to-cart]',
                                        '.add_to_cart_button',
                                    ] : [])
                                ].join(', ')
                            }
                        }
                    ]
                },
                eagerness,
            }
        ]

        if (config.allowExternalLinks && config.crossOriginProxy && action === 'prefetch') {
            rulesList.push({
                source: 'document',
                where: {
                    and: [
                        { href_matches: 'https://*/*' },
                        ...(config.whitelist ? [{ selector_matches: '[data-flash], [data-instant]' }] : []),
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
                                    ...(config.cartSafeguards ? [
                                        '[href*="/cart"]',
                                        '[href*="/checkout"]',
                                        '[href*="/basket"]',
                                        '[href*="add-to-cart="]',
                                        '.add_to_cart_button',
                                    ] : [])
                                ].join(', ')
                            }
                        }
                    ]
                },
                requires: ['anonymous-client-ip-when-cross-origin'],
                eagerness: 'conservative',
            })
        }

        const documentRule = {
            [action]: rulesList
        }

        script.textContent = JSON.stringify(documentRule).replace(/<\/script/gi, '<\\/script')
        const target = document.head || document.documentElement
        if (target) target.appendChild(script)
        return true
    } catch (err) {
        logDebug('Document Rules injection failed, falling back to dynamic list:', err)
        return false
    }
}

export function preloadUsingSpeculationList(url, type) {
    const config = getConfig()
    const script = document.createElement('script')
    script.type = 'speculationrules'
    script.setAttribute('data-flash-rules', '')
    if (config.nonce) {
        const sanitizedNonce = String(config.nonce).replace(/["'<>]/g, '')
        script.nonce = sanitizedNonce
        script.setAttribute('nonce', sanitizedNonce)
    }
    const safeType = type === 'prerender' ? 'prerender' : 'prefetch'

    let isCrossOrigin = false
    try {
        const loc = typeof location !== 'undefined' ? location.href : undefined
        if (loc) {
            const parsed = new URL(url, loc)
            if (parsed.origin !== location.origin) {
                isCrossOrigin = true
            }
        }
    } catch {}

    const ruleObj = {
        source: 'list',
        urls: [url]
    }

    if (isCrossOrigin && config.crossOriginProxy && safeType === 'prefetch') {
        ruleObj.requires = ['anonymous-client-ip-when-cross-origin']
    }

    script.textContent = JSON.stringify({
        [safeType]: [ruleObj]
    }).replace(/<\/script/gi, '<\\/script')
    const target = document.head || document.documentElement
    if (target) {
        target.appendChild(script)
        _activeRuleNodes.push(script)
        if (_activeRuleNodes.length > 20) {
            const old = _activeRuleNodes.shift()
            if (old && old.parentNode) old.parentNode.removeChild(old)
        }
    } else {
        return Promise.resolve()
    }
    return new Promise(resolve => setTimeout(resolve, 400))
}

export function preloadUsingLink(url, priority = 'auto') {
    return new Promise((resolve) => {
        const target = (typeof document !== 'undefined') ? (document.head || document.documentElement) : null
        if (!target) {
            resolve()
            return
        }
        const link = document.createElement('link')
        link.rel = 'prefetch'
        link.href = url
        link.as = 'document'
        link.setAttribute('data-flash-link', '')
        if (priority !== 'auto') {
            link.fetchPriority = priority
        }
        let settled = false
        const done = () => {
            if (!settled) {
                settled = true
                resolve()
            }
        }
        link.addEventListener('load', done, { once: true })
        link.addEventListener('error', done, { once: true })
        setTimeout(done, 500)
        target.appendChild(link)
        _activeLinkNodes.push(link)
        if (_activeLinkNodes.length > 25) {
            const old = _activeLinkNodes.shift()
            if (old && old.parentNode) old.parentNode.removeChild(old)
        }
    })
}

export function parseRetryAfter(header) {
    if (!header) return 30
    const asSeconds = Number(header)
    const parsed = Number.isFinite(asSeconds)
        ? asSeconds
        : (Date.parse(header) - Date.now()) / 1000
    return Number.isFinite(parsed) ? Math.min(300, Math.max(0, Math.round(parsed))) : 30
}

export async function preloadUsingFetch(url) {
    try {
        const res = await fetch(url, {
            priority: 'low',
            credentials: 'same-origin',
            headers: { 'Purpose': 'prefetch' }
        })

        const config = getConfig()
        // Backpressure handling (429 Too Many Requests or 503 Service Unavailable)
        if (config.backpressure && (res.status === 429 || res.status === 503)) {
            const rawRetry = res.headers && typeof res.headers.get === 'function' ? res.headers.get('Retry-After') : null
            const retryAfter = parseRetryAfter(rawRetry)
            setBackpressure(retryAfter)
            logDebug(`Server 429/503 received. Backing off prefetch for ${retryAfter}s`)
        }

        return res
    } catch (err) {
        return null
    }
}

