/*! Flash Page v1.4.0 | GPL-3.0-or-later */

const DEFAULT_CONFIG = {
    intensity: 65,
    delayOnHover: 65,
    allowQueryString: false,
    allowExternalLinks: false,
    whitelist: false,
    specrules: 'prefetch', // 'prerender' | 'prefetch' | 'no'
    predictive: false,
    respectDataSaver: true,
    respectBattery: true,
    safariFallback: true,
    maxConcurrent: 3,
    debug: false,
    hud: false,
    subresources: false,
    markov: true,
    backpressure: true,
    intentCone: true,
    filter: null,
    onPreload: null,
    onMetric: null,
    nonce: null,
    adaptiveConcurrency: false,
    beaconUrl: null,
    analytics: null,
    isolateHeatmaps: true,
    cartSafeguards: true,
    priorityQueue: true,
    preconnectCdn: true,
    crossOriginProxy: false,
    markovPersistence: 'session', // 'session' | 'indexeddb' | 'memory'
    serviceWorker: false,
    markovSeeds: null,
    modulepreload: false,
}

let _config = { ...DEFAULT_CONFIG }
let _backpressureUntil = 0
let _cachedBattery = null

function getConfig() {
    return _config
}

function setConfig(newConfig) {
    _config = { ..._config, ...newConfig }
    if (typeof newConfig.intensity === 'number' && !('delayOnHover' in newConfig)) {
        _config.delayOnHover = newConfig.intensity
    }
}

function resetConfig() {
    _config = { ...DEFAULT_CONFIG }
    _backpressureUntil = 0
}

function setBackpressure(retryAfterSeconds = 30) {
    const sec = typeof retryAfterSeconds === 'number' && !isNaN(retryAfterSeconds)
        ? Math.min(retryAfterSeconds, 300)
        : 30
    _backpressureUntil = sec > 0 ? Date.now() + sec * 1000 : 0
}

function getBackpressureUntil() {
    return _backpressureUntil
}

function isServerHealthy() {
    if (!_config.backpressure) return true
    return Date.now() > _backpressureUntil
}

function setCachedBattery(bat) {
    _cachedBattery = bat
}

function parseDatasetConfig(targetDataset) {
    let d = {}
    if (targetDataset) {
        d = targetDataset
    } else if (typeof document !== 'undefined') {
        const bodyDs = document.body ? document.body.dataset : {}
        const scriptDs = (document.currentScript && document.currentScript.dataset) ? document.currentScript.dataset : {}
        d = { ...bodyDs, ...scriptDs }
    }
    const parsed = {}

    // 1. Intensity & Hover Delay
    const intensityVal = d.flashIntensity !== undefined ? d.flashIntensity : d.instantIntensity
    if (intensityVal !== undefined) {
        parsed.intensity = intensityVal
        const asInt = parseInt(parsed.intensity, 10)
        if (!isNaN(asInt)) {
            parsed.delayOnHover = asInt
        }
    }
    if ('flashDelayOnHover' in d) {
        const delay = parseInt(d.flashDelayOnHover, 10)
        if (!isNaN(delay)) {
            parsed.delayOnHover = delay
        }
    }

    // 2. Query String & Cross-Origin
    if ('flashAllowQueryString' in d || 'instantAllowQueryString' in d) parsed.allowQueryString = true
    if ('flashAllowExternalLinks' in d || 'instantAllowExternalLinks' in d) parsed.allowExternalLinks = true

    // 3. Whitelist Mode
    if ('flashWhitelist' in d || 'instantWhitelist' in d) parsed.whitelist = true

    // 4. Speculation Rules Mode ('prefetch' | 'prerender' | 'no')
    if ('flashSpecrules' in d) {
        parsed.specrules = d.flashSpecrules
    }

    // 5. Predictive Trajectory & Intent Cone
    if ('flashPredictive' in d) parsed.predictive = true
    if ('flashNoIntentCone' in d) parsed.intentCone = false

    // 6. Device & Network Guards
    if ('flashNoDataSaver' in d) parsed.respectDataSaver = false
    if ('flashNoBattery' in d) parsed.respectBattery = false

    // 7. Safari / WebKit Fallback
    if ('flashNoSafariFallback' in d) parsed.safariFallback = false

    // 8. Max Concurrent Connections
    if ('flashMaxConcurrent' in d) {
        const max = parseInt(d.flashMaxConcurrent, 10)
        if (!isNaN(max) && max > 0) {
            parsed.maxConcurrent = max
        }
    }

    // 9. Debug & HUD
    if ('flashDebug' in d) parsed.debug = true
    if ('flashHud' in d) parsed.hud = true

    // 10. Subresource Warming
    if ('flashSubresources' in d) parsed.subresources = true

    // 11. Markov Predictive AI
    if ('flashNoMarkov' in d) parsed.markov = false

    // 12. Server Backpressure
    if ('flashNoBackpressure' in d) parsed.backpressure = false

    // 13. CSP Nonce
    if ('flashNonce' in d) parsed.nonce = d.flashNonce
    if (!parsed.nonce && typeof document !== 'undefined' && document.currentScript) {
        if (document.currentScript.nonce) {
            parsed.nonce = document.currentScript.nonce
        } else if (document.currentScript.dataset && document.currentScript.dataset.flashNonce) {
            parsed.nonce = document.currentScript.dataset.flashNonce
        }
    }

    // 14. Adaptive Concurrency
    if ('flashAdaptiveConcurrency' in d) parsed.adaptiveConcurrency = true
    if ('flashNoAdaptiveConcurrency' in d) parsed.adaptiveConcurrency = false

    // 15. Telemetry Beacon URL (strictly validate http/https and prevent mixed content downgrade)
    if ('flashBeaconUrl' in d && d.flashBeaconUrl) {
        try {
            const loc = typeof location !== 'undefined' ? location : null
            const beaconUrlObj = new URL(d.flashBeaconUrl, loc ? loc.href : undefined)
            if (['http:', 'https:'].includes(beaconUrlObj.protocol)) {
                if (!(loc && loc.protocol === 'https:' && beaconUrlObj.protocol === 'http:')) {
                    parsed.beaconUrl = beaconUrlObj.href
                }
            }
        } catch {}
    }

    // 16. Analytics Exporter Mode
    if ('flashAnalytics' in d) parsed.analytics = d.flashAnalytics

    // 17. Heatmap & Session Replay Isolation
    if ('flashNoIsolateHeatmaps' in d) parsed.isolateHeatmaps = false

    // 18. E-Commerce Cart Safeguards
    if ('flashNoCartSafeguards' in d) parsed.cartSafeguards = false
    if ('flashCartSafeguards' in d) parsed.cartSafeguards = true

    // 19. Prioritized Queue Scheduling
    if ('flashNoPriorityQueue' in d) parsed.priorityQueue = false
    if ('flashPriorityQueue' in d) parsed.priorityQueue = true

    // 20. Subresource CDN Preconnect
    if ('flashNoPreconnectCdn' in d) parsed.preconnectCdn = false
    if ('flashPreconnectCdn' in d) parsed.preconnectCdn = true

    // 21. Cross-Origin Private Prefetch Proxy
    if ('flashCrossOriginProxy' in d) parsed.crossOriginProxy = true
    if ('flashNoCrossOriginProxy' in d) parsed.crossOriginProxy = false

    // 22. Markov Model Persistence ('session' | 'indexeddb' | 'memory')
    if ('flashMarkovPersistence' in d && typeof d.flashMarkovPersistence === 'string') {
        const p = d.flashMarkovPersistence.toLowerCase()
        if (['session', 'indexeddb', 'memory'].includes(p)) {
            parsed.markovPersistence = p
        }
    }

    // 23. Service Worker Companion
    if ('flashServiceWorker' in d) parsed.serviceWorker = true
    if ('flashNoServiceWorker' in d) parsed.serviceWorker = false

    // 24. Server-Seeded Markov Priors (JSON object string or same-origin URL)
    if ('flashMarkovSeeds' in d && d.flashMarkovSeeds) {
        const rawSeeds = String(d.flashMarkovSeeds).trim()
        if (rawSeeds.startsWith('{')) {
            try {
                const obj = JSON.parse(rawSeeds)
                if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
                    parsed.markovSeeds = obj
                }
            } catch {}
        } else {
            try {
                const loc = typeof location !== 'undefined' ? location : null
                const seedUrl = new URL(rawSeeds, loc ? loc.href : undefined)
                if (['http:', 'https:'].includes(seedUrl.protocol)) {
                    if ((!loc || seedUrl.origin === loc.origin) && !(loc && loc.protocol === 'https:' && seedUrl.protocol === 'http:')) {
                        parsed.markovSeeds = seedUrl.href
                    }
                }
            } catch {}
        }
    }

    // 25. Subresource ES Module Preload Warming
    if ('flashModulepreload' in d) parsed.modulepreload = true
    if ('flashNoModulepreload' in d) parsed.modulepreload = false

    return parsed
}

function isEnvironmentEligible() {
    // 0. Offline check
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        logDebug('Device offline. Preloading suspended.')
        return false
    }

    // 1. Server Backpressure check
    if (!isServerHealthy()) {
        logDebug('Server backpressure active. Preloading suspended.')
        return false
    }

    // 2. Data Saver & Slow 2G check
    if (_config.respectDataSaver) {
        const conn = typeof navigator !== 'undefined' ? navigator.connection : null
        if (conn) {
            if (conn.saveData) return false
            if (conn.effectiveType && conn.effectiveType.includes('2g')) return false
        }
    }

    // 3. Battery Check
    if (_config.respectBattery && _cachedBattery) {
        if (typeof _cachedBattery.level === 'number' && _cachedBattery.level < 0.20 && !_cachedBattery.charging) {
            return false
        }
    }

    // 4. Low Memory Check (devices with <= 1GB memory)
    if (typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 1) {
        return false
    }

    return true
}

function logDebug(...args) {
    if (_config.debug) {
        console.log('[Flash Page]', ...args)
    }
}

function getAnchorHref(anchor) {
    if (!anchor) return null
    if (typeof anchor.href === 'string') return anchor.href
    if (anchor.href && typeof anchor.href.baseVal === 'string') return anchor.href.baseVal
    if (typeof anchor.getAttribute === 'function') return anchor.getAttribute('href')
    return null
}

function safeDecodeURI(str) {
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

function isUrlPreloadable(url, config = getConfig(), anchor = null) {
    if (!url || typeof url !== 'string' || !url.trim()) return false
    if (!isServerHealthy()) return false

    // Control characters, null bytes, traversal, and protocol obfuscation checks
    const rawTrimmed = url.trim()
    const strippedRaw = rawTrimmed.toLowerCase().replace(/[\x00-\x20\s]/g, '')
    if (strippedRaw.startsWith('javascript:') || strippedRaw.startsWith('data:') || strippedRaw.startsWith('vbscript:')) {
        return false
    }
    if (rawTrimmed.startsWith('\\') || rawTrimmed.startsWith('/\\') || rawTrimmed.startsWith('\\/')) {
        return false
    }
    if (url.includes('\0') || url.includes('%00')) {
        return false
    }
    const decodedUrl = safeDecodeURI(url)
    if (decodedUrl.includes('\0') || decodedUrl.includes('..')) {
        return false
    }

    const loc = typeof location !== 'undefined' ? location : null
    let urlObj
    try {
        urlObj = new URL(rawTrimmed, loc ? loc.href : undefined)
    } catch {
        return false
    }

    // Protocol check & userinfo credential-phishing guard
    if (!['http:', 'https:'].includes(urlObj.protocol)) return false
    if (urlObj.username || urlObj.password) return false
    if (loc && urlObj.protocol === 'http:' && loc.protocol === 'https:') return false

    // Reject preloading the exact current page
    if (loc && urlObj.href === loc.href) {
        return false
    }

    const ds = anchor && anchor.dataset ? anchor.dataset : {}
    const isMarkedAllow = 'flash' in ds || 'instant' in ds

    // Whitelist check
    if (config.whitelist && !isMarkedAllow) {
        return false
    }

    // Origin check
    if (loc && urlObj.origin !== loc.origin) {
        const allowed = config.allowExternalLinks || isMarkedAllow
        if (!allowed) return false
    } else if (!loc && !config.allowExternalLinks && !isMarkedAllow && urlObj.origin) {
        // In environments without location, default to rejecting absolute external origins and protocol-relative variations (//, /\, \/)
        if (rawTrimmed.startsWith('http://') || rawTrimmed.startsWith('https://') || /^[/\\]{2,}/.test(rawTrimmed) || /^[/\\][\\/]/.test(rawTrimmed)) {
            return false
        }
    }

    // Query string check
    if (!config.allowQueryString && urlObj.search && !isMarkedAllow) {
        return false
    }

    // Same-page hash anchor check
    if (loc && urlObj.hash && (urlObj.pathname + urlObj.search === loc.pathname + loc.search)) {
        return false
    }

    // Action & Auth path check (sensitive endpoints, login/logout, OAuth/SSO, destructive routes) with multi-pass decoding
    const path = safeDecodeURI(urlObj.pathname).toLowerCase()
    if (/(^|\/)(login|signin|sign-in|log-in|logout|signout|sign-out|log-out|oauth|sso|reset-password|forgot-password|delete|destroy|remove|admin|wp-admin|wp-login)(\/|$|\.)/i.test(path)) {
        return false
    }

    // Action query check with multi-pass decoding
    if (urlObj.search) {
        const query = safeDecodeURI(urlObj.search).toLowerCase()
        if (/[?&](action|act|do|op)=(logout|signout|delete|destroy|remove)(&|$)/i.test(query)) {
            return false
        }
    }

    // E-Commerce Cart & Checkout Guard
    if (config.cartSafeguards) {
        if (/(^|\/)(cart|checkout|basket|bag|shopping-cart|shopping-basket|my-cart|orders?|my-account|customer\/account|account|billing|payment)(\/|$|\.)/i.test(path)) {
            return false
        }
        if (urlObj.search) {
            const query = safeDecodeURI(urlObj.search).toLowerCase()
            if (/[?&](add-to-cart|wc-ajax|empty-cart|cart_action|cart-action|remove_item|undo_item)(=|&|$)/i.test(query)) {
                return false
            }
        }
    }

    // Custom user filter callback
    if (typeof config.filter === 'function') {
        try {
            if (!config.filter(urlObj, anchor)) return false
        } catch {
            return false
        }
    }

    return true
}

function isPreloadable(anchor) {
    if (!anchor) return false

    // Server health check
    if (!isServerHealthy()) return false

    // Normalize raw href from HTMLAnchorElement, SVGAElement, or generic element
    const rawHref = getAnchorHref(anchor)
    if (!rawHref || typeof rawHref !== 'string' || !rawHref.trim()) return false

    const config = getConfig()
    const ds = anchor.dataset || {}

    const isMarkedAllow = 'flash' in ds || 'instant' in ds
    const isMarkedDisallow = 'noFlash' in ds || 'noInstant' in ds

    // Whitelist check
    if (config.whitelist && !isMarkedAllow) {
        return false
    }

    // Blacklist check
    if (isMarkedDisallow) {
        return false
    }

    // Download attribute check
    if (typeof anchor.hasAttribute === 'function' && anchor.hasAttribute('download')) {
        return false
    }

    // Target attribute check (normalize HTMLAnchorElement and SVGAElement target)
    const targetVal = typeof anchor.target === 'string'
        ? anchor.target
        : (anchor.target && typeof anchor.target.baseVal === 'string'
            ? anchor.target.baseVal
            : (typeof anchor.getAttribute === 'function' ? anchor.getAttribute('target') : null))
    if (targetVal && targetVal !== '_self') {
        return false
    }

    // Rel check: nofollow
    const relVal = anchor.relList && typeof anchor.relList.contains === 'function'
        ? anchor.relList.contains('nofollow')
        : (typeof anchor.getAttribute === 'function' && /\bnofollow\b/i.test(anchor.getAttribute('rel') || ''))
    if (relVal) {
        return false
    }

    // Action links check (Rails, Turbo, HTMX)
    if (typeof anchor.hasAttribute === 'function') {
        if (anchor.hasAttribute('data-method') ||
                anchor.hasAttribute('data-turbo-method') ||
                anchor.hasAttribute('hx-post') ||
                anchor.hasAttribute('hx-delete') ||
                anchor.hasAttribute('hx-put') ||
                anchor.hasAttribute('hx-patch')) {
            return false
        }
    }

    // E-Commerce attribute and class checks
    if (config.cartSafeguards) {
        if (typeof anchor.hasAttribute === 'function') {
            if (anchor.hasAttribute('data-cart-action') ||
                anchor.hasAttribute('data-add-to-cart') ||
                anchor.hasAttribute('data-woocommerce')) {
                return false
            }
        }
        if (anchor.classList && typeof anchor.classList.contains === 'function') {
            if (anchor.classList.contains('add_to_cart_button') ||
                anchor.classList.contains('single_add_to_cart_button') ||
                anchor.classList.contains('ajax_add_to_cart')) {
                return false
            }
        }
    }

    return isUrlPreloadable(rawHref, config, anchor)
}

function isolateHeatmaps() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return
    const config = getConfig()
    if (!config.isolateHeatmaps) return

    if ('prerendering' in document && document.prerendering) {
        if (window.hj && typeof window.hj.pause === 'function') {
            try { window.hj.pause() } catch {}
        }
        if (window.clarity && typeof window.clarity.pause === 'function') {
            try { window.clarity.pause() } catch {}
        }
        if (window.FS && typeof window.FS.shutdown === 'function') {
            try { window.FS.shutdown() } catch {}
        }

        document.addEventListener('prerenderingchange', () => {
            if (window.hj && typeof window.hj.resume === 'function') {
                try { window.hj.resume() } catch {}
            }
            if (window.clarity && typeof window.clarity.resume === 'function') {
                try { window.clarity.resume() } catch {}
            }
            if (window.FS && typeof window.FS.restart === 'function') {
                try { window.FS.restart() } catch {}
            }
        }, { once: true })
    }
}

let _speculationMode = 'none' // 'document-rules' | 'speculation-list' | 'link' | 'fetch'
let _activeLinkNodes = []
let _activeRuleNodes = []

function getEngine() {
    return _speculationMode
}

function resetEngine() {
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

function setupEngine() {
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

function buildExcludedSelectorList(config) {
    return [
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
        '[href*="/login"]',
        '[href*="/signin"]',
        '[href*="/oauth"]',
        '[href*="/sso"]',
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

function setupDocumentSpeculationRules() {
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
        const excludedSelectors = buildExcludedSelectorList(config)

        const rulesList = [
            {
                source: 'document',
                where: {
                    and: [
                        { href_matches: '/*' },
                        ...(config.whitelist ? [{ selector_matches: '[data-flash], [data-instant]' }] : []),
                        {
                            not: {
                                selector_matches: excludedSelectors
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
                                selector_matches: excludedSelectors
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

function preloadUsingSpeculationList(url, type) {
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

function preloadUsingLink(url, priority = 'auto') {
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

function parseRetryAfter(header) {
    if (!header) return 30
    const asSeconds = Number(header)
    const parsed = Number.isFinite(asSeconds)
        ? asSeconds
        : (Date.parse(header) - Date.now()) / 1000
    return Number.isFinite(parsed) ? Math.min(300, Math.max(0, Math.round(parsed))) : 30
}

async function preloadUsingFetch(url) {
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

let _preloadedUrls = new Set()
let _inflightCount = 0
let _prefetchQueue = []
let _listeners = []

function getEffectiveConcurrency(config = getConfig()) {
    const baseConcurrent = (typeof config.maxConcurrent === 'number' && config.maxConcurrent > 0)
        ? config.maxConcurrent
        : 3
    if (!config.adaptiveConcurrency) return baseConcurrent
    if (typeof navigator !== 'undefined' && navigator.connection) {
        const conn = navigator.connection
        if ((typeof conn.downlink === 'number' && conn.downlink >= 10) || (typeof conn.rtt === 'number' && conn.rtt > 0 && conn.rtt < 50)) {
            return Math.min(6, Math.max(baseConcurrent, baseConcurrent * 2))
        }
        if ((typeof conn.downlink === 'number' && conn.downlink < 1.5) || (typeof conn.rtt === 'number' && conn.rtt > 250)) {
            return 1
        }
    }
    return baseConcurrent
}

function getPriorityWeight(priority) {
    if (priority === 'high') return 3
    if (priority === 'low') return 1
    return 2 // 'auto', 'medium', or undefined
}

function getQueueStatus() {
    return {
        preloadedCount: _preloadedUrls.size,
        inflightCount: _inflightCount,
        queueLength: _prefetchQueue.length,
        preloadedUrls: _preloadedUrls,
        effectiveConcurrency: getEffectiveConcurrency(),
        queue: _prefetchQueue.map(item => ({ url: item.url, priority: item.priority })),
    }
}

function resetQueue() {
    _prefetchQueue = []
    _preloadedUrls.clear()
    _inflightCount = 0
    _listeners = []
}

function onQueueChange(fn) {
    _listeners.push(fn)
}

function notifyListeners() {
    _listeners.forEach(fn => {
        try { fn() } catch {}
    })
}

function normalizePreloadUrl(url) {
    if (!url || typeof url !== 'string') return url
    try {
        const loc = typeof location !== 'undefined' ? location.href : undefined
        return loc ? new URL(url, loc).href : url
    } catch {
        return url
    }
}

function hasPreloaded(url) {
    return _preloadedUrls.has(normalizePreloadUrl(url))
}

function enqueuePrefetch(url, priority = 'auto', onSubresources) {
    const normalizedUrl = normalizePreloadUrl(url)
    _preloadedUrls.add(normalizedUrl)
    const config = getConfig()
    const weight = getPriorityWeight(priority)
    const item = { url: normalizedUrl, priority, onSubresources, weight, timestamp: Date.now() }

    if (config.priorityQueue) {
        // Insert before the first item with less-or-equal weight (priority order + LIFO within tier)
        const idx = _prefetchQueue.findIndex(q => q.weight <= weight)
        if (idx === -1) {
            _prefetchQueue.push(item)
        } else {
            _prefetchQueue.splice(idx, 0, item)
        }
    } else {
        _prefetchQueue.push(item)
    }

    notifyListeners()
    processQueue()
}

function processQueue() {
    const config = getConfig()
    if (!isServerHealthy()) {
        _prefetchQueue = []
        notifyListeners()
        return
    }
    const limit = getEffectiveConcurrency(config)
    while (_inflightCount < limit && _prefetchQueue.length > 0) {
        const { url, priority, onSubresources } = _prefetchQueue.shift()
        _inflightCount++
        notifyListeners()

        executePreload(url, priority, onSubresources).finally(() => {
            _inflightCount--
            notifyListeners()
            processQueue()
        })
    }
}

async function executePreload(url, priority, onSubresources) {
    let mode = getEngine()
    if (mode === 'none') {
        mode = setupEngine()
    }
    const config = getConfig()
    logDebug(`[${mode}] Preloading: ${url} (priority: ${priority})`)

    try {
        let responseText = null

        if (typeof config.onPreload === 'function') {
            try { config.onPreload(url, mode) } catch {}
        }

        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            try {
                window.dispatchEvent(new CustomEvent('flash:preload', { detail: { url, engine: mode } }))
            } catch {}
        }

        if (mode === 'document-rules') {
            await preloadUsingSpeculationList(url, config.specrules === 'prerender' ? 'prerender' : 'prefetch')
        } else if (mode === 'speculation-list') {
            await preloadUsingSpeculationList(url, config.specrules === 'prerender' ? 'prerender' : 'prefetch')
        } else if (mode === 'link') {
            await preloadUsingLink(url, priority)
        } else if (mode === 'fetch') {
            const res = await preloadUsingFetch(url)
            if (res && res.ok && typeof res.text === 'function') {
                responseText = await res.text()
            }
        }

        if ((config.subresources || config.modulepreload) && responseText && typeof onSubresources === 'function') {
            onSubresources(responseText)
        }
    } catch (err) {
        logDebug('Preload failed for:', url, err)
    }
}

let _hoverTimer = null
let _currentHoverAnchor = null
let _lastPointerX = 0
let _lastPointerY = 0
let _lastPointerTime = 0
let _isRapidScrolling = false
let _scrollTimeout = null
let _lastTouchTimestamp = 0

function isRapidScrolling() {
    return _isRapidScrolling
}

function getLastTouchTimestamp() {
    return _lastTouchTimestamp
}

function resetInputState() {
    if (_hoverTimer) {
        clearTimeout(_hoverTimer)
        _hoverTimer = null
    }
    if (_scrollTimeout) {
        clearTimeout(_scrollTimeout)
        _scrollTimeout = null
    }
    _currentHoverAnchor = null
    _isRapidScrolling = false
    _lastTouchTimestamp = 0
}

function findAnchorFromEvent(event) {
    if (!event) return null
    if (typeof event.composedPath === 'function') {
        const path = event.composedPath()
        for (let i = 0; i < path.length; i++) {
            const el = path[i]
            if (el && el.nodeType === 1) {
                if (el.tagName && el.tagName.toLowerCase() === 'a') return el
                if (typeof el.closest === 'function') {
                    const a = el.closest('a')
                    if (a) return a
                }
            }
        }
    }
    return event.target && event.target.closest ? event.target.closest('a') : null
}

function setupEventListeners(signal, onPreloadRequest, onToggleHUD) {
    const config = getConfig()
    const isMousedownOnly = config.intensity === 'mousedown-only'
    const isMousedown = config.intensity === 'mousedown'
    const isViewport = config.intensity === 'viewport' || config.intensity === 'viewport-all'

    // Monitor battery changes asynchronously if supported
    if (typeof navigator !== 'undefined' && 'getBattery' in navigator && typeof navigator.getBattery === 'function') {
        navigator.getBattery().then(bat => {
            if (signal && signal.aborted) return
            setCachedBattery(bat)
            bat.addEventListener('levelchange', () => { setCachedBattery(bat) }, { signal })
            bat.addEventListener('chargingchange', () => { setCachedBattery(bat) }, { signal })
        }).catch(() => {})
    }

    // 1. Keyboard Shortcut for DevTools HUD (Ctrl + Shift + F or Cmd + Shift + F)
    if (typeof onToggleHUD === 'function') {
        document.addEventListener('keydown', (event) => {
            if ((event.ctrlKey || event.metaKey) && event.shiftKey && (event.key === 'F' || event.key === 'f')) {
                event.preventDefault()
                onToggleHUD()
            }
        }, { signal })
    }

    // 2. Pointer Down (Mobile touch tap & Desktop click start)
    document.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'touch') {
            _lastTouchTimestamp = Date.now()
        }
        const anchor = findAnchorFromEvent(event)
        if (isPreloadable(anchor)) {
            const href = getAnchorHref(anchor)
            const rawPrio = anchor && anchor.dataset && anchor.dataset.flashPriority
            const prio = ['high', 'low', 'auto'].includes(rawPrio) ? rawPrio : 'high'
            if (href) onPreloadRequest(href, prio)
        }
    }, { capture: true, passive: true, signal })

    // 3. Pointer Over (Desktop mouse hover)
    if (!isMousedownOnly) {
        document.addEventListener('pointerover', (event) => {
            if (event.pointerType !== 'mouse') return
            // Ignore synthetic mouse events fired immediately after touch taps on mobile
            if (_lastTouchTimestamp && (Date.now() - _lastTouchTimestamp) < 500) return

            const anchor = findAnchorFromEvent(event)
            if (!anchor || anchor === _currentHoverAnchor || !isPreloadable(anchor)) return

            _currentHoverAnchor = anchor

            const onLeave = (e) => {
                if (e.relatedTarget && anchor.contains(e.relatedTarget)) {
                    return
                }
                if (_hoverTimer) {
                    clearTimeout(_hoverTimer)
                    _hoverTimer = null
                }
                _currentHoverAnchor = null
                anchor.removeEventListener('pointerout', onLeave)
            }
            anchor.addEventListener('pointerout', onLeave, signal ? { passive: true, signal } : { passive: true })

            if (isMousedown) return

            let delay = config.delayOnHover
            if (anchor.dataset) {
                if (anchor.dataset.flashIntensity) {
                    const parsed = parseInt(anchor.dataset.flashIntensity, 10)
                    if (!isNaN(parsed)) delay = parsed
                } else if (anchor.dataset.instantIntensity) {
                    const parsed = parseInt(anchor.dataset.instantIntensity, 10)
                    if (!isNaN(parsed)) delay = parsed
                }
            }

            _hoverTimer = setTimeout(() => {
                const href = getAnchorHref(anchor)
                const rawPrio = anchor && anchor.dataset && anchor.dataset.flashPriority
                const prio = ['high', 'low', 'auto'].includes(rawPrio) ? rawPrio : 'high'
                if (href) onPreloadRequest(href, prio)
                _hoverTimer = null
            }, delay)
        }, { capture: true, passive: true, signal })
    }

    // 4. Predictive Cursor Trajectory with Intent Cone
    if (config.predictive || config.intensity === 'predictive' || config.intensity === 'intent-cone') {
        document.addEventListener('pointermove', (e) => onPointerMoveTrajectory(e, onPreloadRequest), { passive: true, signal })
    }

    // 5. Scroll Acceleration Detection for Viewport Mode
    if (isViewport) {
        window.addEventListener('scroll', () => {
            _isRapidScrolling = true
            if (_scrollTimeout) clearTimeout(_scrollTimeout)
            _scrollTimeout = setTimeout(() => {
                _isRapidScrolling = false
            }, 150)
        }, { passive: true, signal })
    }
}

function onPointerMoveTrajectory(event, onPreloadRequest) {
    if (event.pointerType !== 'mouse') return

    const now = performance.now()
    const dt = now - _lastPointerTime
    if (dt < 25) return // Throttle trajectory calculation to ~40Hz

    const vx = (event.clientX - _lastPointerX) / dt
    const vy = (event.clientY - _lastPointerY) / dt
    _lastPointerX = event.clientX
    _lastPointerY = event.clientY
    _lastPointerTime = now

    const speedSq = vx * vx + vy * vy
    if (speedSq < 0.1 || speedSq > 15) return // Ignore stationary or violent flicks

    const config = getConfig()
    const projDist = 120
    const testPoints = [
        { x: Math.round(event.clientX + vx * projDist), y: Math.round(event.clientY + vy * projDist) }
    ]

    if (config.intentCone) {
        const len = Math.sqrt(speedSq)
        const nx = -vy / len
        const ny = vx / len
        const spread = 25
        testPoints.push(
            { x: Math.round(event.clientX + vx * projDist + nx * spread), y: Math.round(event.clientY + vy * projDist + ny * spread) },
            { x: Math.round(event.clientX + vx * projDist - nx * spread), y: Math.round(event.clientY + vy * projDist - ny * spread) }
        )
    }

    for (const pt of testPoints) {
        if (pt.x < 0 || pt.x > window.innerWidth || pt.y < 0 || pt.y > window.innerHeight) continue
        const element = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(pt.x, pt.y) : null
        const anchor = element && element.closest ? element.closest('a') : null
        if (isPreloadable(anchor)) {
            const href = getAnchorHref(anchor)
            if (href) onPreloadRequest(href, 'low')
            break
        }
    }
}

let _intersectionObserver = null
let _mutationObserver = null

function resetViewportObservers() {
    if (_intersectionObserver) {
        _intersectionObserver.disconnect()
        _intersectionObserver = null
    }
    if (_mutationObserver) {
        _mutationObserver.disconnect()
        _mutationObserver = null
    }
}

function collectAnchors(root) {
    if (!root) return []
    const results = []
    if (root.querySelectorAll) {
        root.querySelectorAll('a').forEach(a => results.push(a))
        try {
            root.querySelectorAll('*').forEach(el => {
                if (el.shadowRoot && el.shadowRoot.querySelectorAll) {
                    el.shadowRoot.querySelectorAll('a').forEach(a => results.push(a))
                }
            })
        } catch {}
    }
    return results
}

function setupViewportAndDynamicObserver(signal, onPreloadRequest) {
    const config = getConfig()
    const isViewport = config.intensity === 'viewport' || config.intensity === 'viewport-all'
    if (!isViewport) return

    if (config.intensity === 'viewport') {
        const isSmallScreen = (document.documentElement.clientWidth * document.documentElement.clientHeight) < 450000
        if (!isSmallScreen) return
    }

    const requestIdle = window.requestIdleCallback || ((cb) => setTimeout(cb, 100))

    requestIdle(() => {
        if (signal && signal.aborted) return

        _intersectionObserver = new IntersectionObserver((entries) => {
            if (isRapidScrolling()) return

            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    const anchor = entry.target
                    if (_intersectionObserver) _intersectionObserver.unobserve(anchor)
                    const href = getAnchorHref(anchor)
                    if (href) onPreloadRequest(href, 'auto')
                }
            })
        }, { rootMargin: '200px' })

        // Observe initial links (including open shadow roots)
        collectAnchors(document).forEach((anchor) => {
            if (isPreloadable(anchor)) _intersectionObserver.observe(anchor)
        })

        // Dynamic SPA & Infinite Scroll observation
        _mutationObserver = new MutationObserver((mutations) => {
            for (const m of mutations) {
                for (const node of m.addedNodes) {
                    if (node.nodeType !== (typeof Node !== 'undefined' ? Node.ELEMENT_NODE : 1)) continue
                    const anchors = node.matches && node.matches('a') ? [node] : collectAnchors(node)
                    anchors.forEach((a) => {
                        if (isPreloadable(a) && _intersectionObserver) {
                            _intersectionObserver.observe(a)
                        }
                    })
                }
            }
        })

        const bodyTarget = document.body || document.documentElement
        if (bodyTarget) {
            _mutationObserver.observe(bodyTarget, { childList: true, subtree: true })
        }
    })
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
let _memStorage = {}
let _dbPromise = null

function resetMarkovState() {
    _memStorage = {}
    _dbPromise = null
}

function getIDB() {
    if (typeof indexedDB === 'undefined') return null
    if (_dbPromise) return _dbPromise
    _dbPromise = new Promise((resolve) => {
        try {
            const req = indexedDB.open('flash_page_db', 1)
            req.onupgradeneeded = (e) => {
                const db = e.target.result
                if (!db.objectStoreNames.contains('markov_store')) {
                    db.createObjectStore('markov_store')
                }
            }
            req.onsuccess = (e) => resolve(e.target.result)
            req.onerror = () => resolve(null)
        } catch {
            resolve(null)
        }
    })
    return _dbPromise
}

async function persistToIDB(key, val) {
    try {
        const db = await getIDB()
        if (!db) return
        const tx = db.transaction('markov_store', 'readwrite')
        const store = tx.objectStore('markov_store')
        store.put(val, key)
    } catch {}
}

function sanitizeMatrix(rawObj) {
    const clean = {}
    if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) return clean
    for (const key of Object.keys(rawObj)) {
        if (FORBIDDEN_KEYS.has(key) || key.length > 512) continue
        const val = rawObj[key]
        if (val && typeof val === 'object' && !Array.isArray(val)) {
            const cleanSub = {}
            for (const subKey of Object.keys(val)) {
                if (FORBIDDEN_KEYS.has(subKey) || subKey.length > 512) continue
                const count = val[subKey]
                if (typeof count === 'number' && Number.isFinite(count) && count > 0) {
                    cleanSub[subKey] = Math.min(count, 100000)
                }
            }
            clean[key] = cleanSub
        }
    }
    return clean
}

function getStoredMatrix(storageKey) {
    const config = getConfig()
    if (config.markovPersistence === 'memory') {
        return sanitizeMatrix(_memStorage[storageKey])
    }
    if (typeof localStorage !== 'undefined') {
        try {
            const raw = localStorage.getItem(storageKey)
            if (raw) {
                const parsed = JSON.parse(raw)
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    return sanitizeMatrix(parsed)
                }
            }
        } catch {}
    }
    return sanitizeMatrix(_memStorage[storageKey])
}

function saveStoredMatrix(storageKey, matrix) {
    const config = getConfig()
    _memStorage[storageKey] = matrix
    if (config.markovPersistence !== 'memory' && typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(storageKey, JSON.stringify(matrix))
        } catch {}
    }
    if (config.markovPersistence === 'indexeddb') {
        persistToIDB(storageKey, matrix)
    }
}

function mergeSeedBucket(targetMatrix, seedBucket) {
    const cleanSeeds = sanitizeMatrix(seedBucket)
    let currentCount = Object.keys(targetMatrix).filter(k => !FORBIDDEN_KEYS.has(k)).length
    for (const [src, dests] of Object.entries(cleanSeeds)) {
        if (currentCount >= 50) break
        if (FORBIDDEN_KEYS.has(src)) continue
        if (!Object.prototype.hasOwnProperty.call(targetMatrix, src)) {
            const limitedDests = {}
            for (const [d, c] of Object.entries(dests).slice(0, 5)) {
                if (!FORBIDDEN_KEYS.has(d)) limitedDests[d] = c
            }
            if (Object.keys(limitedDests).length > 0) {
                targetMatrix[src] = limitedDests
                currentCount++
            }
        }
    }
}

function seedMarkovModel(seeds) {
    try {
        if (!seeds || typeof seeds !== 'object' || Array.isArray(seeds)) return false

        const firstOrderSeeds = {}
        const secondOrderSeeds = {}

        for (const [key, val] of Object.entries(seeds)) {
            if (FORBIDDEN_KEYS.has(key) || !val || typeof val !== 'object' || Array.isArray(val)) continue
            if (key.includes(' > ')) {
                secondOrderSeeds[key] = val
            } else {
                firstOrderSeeds[key] = val
            }
        }

        if (Object.keys(firstOrderSeeds).length > 0) {
            const matrix1 = getStoredMatrix('flash_markov')
            mergeSeedBucket(matrix1, firstOrderSeeds)
            saveStoredMatrix('flash_markov', matrix1)
        }

        if (Object.keys(secondOrderSeeds).length > 0) {
            const matrix2 = getStoredMatrix('flash_markov_2nd')
            mergeSeedBucket(matrix2, secondOrderSeeds)
            saveStoredMatrix('flash_markov_2nd', matrix2)
        }

        return true
    } catch {
        return false
    }
}

async function fetchAndSeedMarkov(seedUrl) {
    try {
        if (typeof fetch !== 'function' || typeof seedUrl !== 'string') return
        const loc = typeof location !== 'undefined' ? location : null
        const parsed = new URL(seedUrl, loc ? loc.href : undefined)
        if (!['http:', 'https:'].includes(parsed.protocol)) return
        if (loc && parsed.origin !== loc.origin) return
        if (loc && loc.protocol === 'https:' && parsed.protocol === 'http:') return

        const res = await fetch(parsed.href, {
            credentials: 'omit',
            priority: 'low'
        })
        if (!res || !res.ok) return
        const rawText = typeof res.text === 'function' ? await res.text() : JSON.stringify(await res.json())
        if (!rawText || rawText.length > 131072) return
        const data = JSON.parse(rawText)
        seedMarkovModel(data)
    } catch {}
}

function initMarkovModel(onPreloadRequest, signal = null) {
    const config = getConfig()
    if (!config.markov || typeof window === 'undefined') return

    try {
        if (config.markovSeeds) {
            if (typeof config.markovSeeds === 'object') {
                seedMarkovModel(config.markovSeeds)
            } else if (typeof config.markovSeeds === 'string') {
                const requestIdleSeed = window.requestIdleCallback || ((cb) => setTimeout(cb, 250))
                requestIdleSeed(() => {
                    if (signal && signal.aborted) return
                    fetchAndSeedMarkov(config.markovSeeds)
                })
            }
        }
        const prevPath = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('flash_last_path') : null
        const prev2Path = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('flash_prev2_path') : null
        const currentPath = location.pathname

        if (prevPath && prevPath !== currentPath) {
            recordTransition(prevPath, currentPath)
            if (prev2Path && prev2Path !== prevPath) {
                recordTransition2(prev2Path, prevPath, currentPath)
            }
        }
        if (typeof sessionStorage !== 'undefined') {
            if (prevPath && prevPath !== currentPath) {
                sessionStorage.setItem('flash_prev2_path', prevPath)
            }
            sessionStorage.setItem('flash_last_path', currentPath)
        }

        // Schedule idle prediction
        const requestIdle = window.requestIdleCallback || ((cb) => setTimeout(cb, 200))
        requestIdle(() => {
            if (signal && signal.aborted) return
            const predictedPath = predictNextLink(currentPath, prevPath)
            if (predictedPath) {
                logDebug(`[Markov Model] High probability next destination predicted: ${predictedPath}`)
                const anchors = document.querySelectorAll('a')
                for (const a of anchors) {
                    const href = getAnchorHref(a)
                    if (!href) continue
                    try {
                        const parsed = new URL(href, location.href)
                        if (parsed.pathname === predictedPath && isPreloadable(a)) {
                            onPreloadRequest(href, 'low')
                            break
                        }
                    } catch {}
                }
            }
        })
    } catch {}
}

function recordTransition(fromPath, toPath) {
    try {
        if (!fromPath || !toPath) return
        if (typeof fromPath !== 'string' || typeof toPath !== 'string') return
        if (FORBIDDEN_KEYS.has(fromPath) || FORBIDDEN_KEYS.has(toPath)) return

        const matrix = getStoredMatrix('flash_markov')
        const entry = (Object.prototype.hasOwnProperty.call(matrix, fromPath) && typeof matrix[fromPath] === 'object' && !Array.isArray(matrix[fromPath]))
            ? matrix[fromPath]
            : {}
        delete matrix[fromPath] // re-insert so recently used paths survive
        entry[toPath] = (typeof entry[toPath] === 'number' ? entry[toPath] : 0) + 1

        const dests = Object.keys(entry).filter(d => !FORBIDDEN_KEYS.has(d))
        if (dests.length > 5) {
            const weakest = dests
                .filter(d => d !== toPath)
                .sort((a, b) => entry[a] - entry[b])[0]
            if (weakest) delete entry[weakest]
        }
        matrix[fromPath] = entry

        // Cap matrix to 50 source paths (a few KB at most)
        const keys = Object.keys(matrix).filter(k => !FORBIDDEN_KEYS.has(k))
        if (keys.length > 50) {
            delete matrix[keys[0]]
        }

        saveStoredMatrix('flash_markov', matrix)
    } catch {}
}

function recordTransition2(fromPath1, fromPath2, toPath) {
    try {
        if (!fromPath1 || !fromPath2 || !toPath) return
        if (typeof fromPath1 !== 'string' || typeof fromPath2 !== 'string' || typeof toPath !== 'string') return
        if (FORBIDDEN_KEYS.has(fromPath1) || FORBIDDEN_KEYS.has(fromPath2) || FORBIDDEN_KEYS.has(toPath)) return

        const seqKey = `${fromPath1} > ${fromPath2}`
        if (FORBIDDEN_KEYS.has(seqKey)) return

        const matrix = getStoredMatrix('flash_markov_2nd')
        const entry = (Object.prototype.hasOwnProperty.call(matrix, seqKey) && typeof matrix[seqKey] === 'object' && !Array.isArray(matrix[seqKey]))
            ? matrix[seqKey]
            : {}
        delete matrix[seqKey]
        entry[toPath] = (typeof entry[toPath] === 'number' ? entry[toPath] : 0) + 1

        const dests = Object.keys(entry).filter(d => !FORBIDDEN_KEYS.has(d))
        if (dests.length > 5) {
            const weakest = dests
                .filter(d => d !== toPath)
                .sort((a, b) => entry[a] - entry[b])[0]
            if (weakest) delete entry[weakest]
        }
        matrix[seqKey] = entry

        const keys = Object.keys(matrix).filter(k => !FORBIDDEN_KEYS.has(k))
        if (keys.length > 50) {
            delete matrix[keys[0]]
        }

        saveStoredMatrix('flash_markov_2nd', matrix)
    } catch {}
}

function predictNextLink(fromPath, prevPath = null) {
    try {
        if (!fromPath || typeof fromPath !== 'string') return null
        if (FORBIDDEN_KEYS.has(fromPath)) return null

        // 1. Try 2nd-order Markov prediction if priorPath is available
        const priorPath = prevPath || (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('flash_prev2_path') : null)
        if (priorPath && typeof priorPath === 'string' && !FORBIDDEN_KEYS.has(priorPath)) {
            const seqKey = `${priorPath} > ${fromPath}`
            const matrix2 = getStoredMatrix('flash_markov_2nd')
            if (Object.prototype.hasOwnProperty.call(matrix2, seqKey)) {
                const dests2 = matrix2[seqKey]
                if (dests2 && typeof dests2 === 'object' && !Array.isArray(dests2)) {
                    let total2 = 0
                    let bestDest2 = null
                    let maxCount2 = 0
                    for (const [dest, count] of Object.entries(dests2)) {
                        if (FORBIDDEN_KEYS.has(dest) || typeof count !== 'number') continue
                        total2 += count
                        if (count > maxCount2) {
                            maxCount2 = count
                            bestDest2 = dest
                        }
                    }
                    if (total2 >= 2 && (maxCount2 / total2) >= 0.60) {
                        return bestDest2
                    }
                }
            }
        }

        // 2. Fall back to 1st-order Markov prediction
        const matrix = getStoredMatrix('flash_markov')
        if (!Object.prototype.hasOwnProperty.call(matrix, fromPath)) return null

        const destinations = matrix[fromPath]
        if (!destinations || typeof destinations !== 'object' || Array.isArray(destinations)) return null

        let total = 0
        let bestDest = null
        let maxCount = 0

        for (const [dest, count] of Object.entries(destinations)) {
            if (FORBIDDEN_KEYS.has(dest) || typeof count !== 'number') continue
            total += count
            if (count > maxCount) {
                maxCount = count
                bestDest = dest
            }
        }

        // Require at least 3 historical visits and >= 60% probability
        if (total >= 3 && (maxCount / total) >= 0.60) {
            return bestDest
        }
        return null
    } catch {
        return null
    }
}

async function registerServiceWorker(swPath = '/flashpage.sw.js', options = {}) {
    if (typeof window === 'undefined' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
        return null
    }

    if (!swPath || typeof swPath !== 'string') return null
    const stripped = swPath.trim().toLowerCase().replace(/[\x00-\x20\s]/g, '')
    if (stripped.startsWith('javascript:') || stripped.startsWith('data:') || stripped.startsWith('vbscript:')) {
        return null
    }

    try {
        const registration = await navigator.serviceWorker.register(swPath, {
            scope: options.scope || '/',
            ...options
        })
        logDebug('Service Worker registered successfully with scope:', registration.scope)
        return registration
    } catch (err) {
        logDebug('Service Worker registration failed:', err)
        return null
    }
}

let _preconnectedOrigins = new Set()

function getPreconnectedOrigins() {
    return new Set(_preconnectedOrigins)
}

function resetSubresources() {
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

function extractSubresources(htmlText) {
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

function extractExternalOrigins(htmlText, includeModules = false) {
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

function preconnectOrigins(origins) {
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

function extractModulePreloads(htmlText) {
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

function prewarmSubresources(htmlText, config = getConfig()) {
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

let _hudElement = null
let _hudStyleElement = null

function resetHUD() {
    if (_hudElement && _hudElement.parentNode) {
        _hudElement.parentNode.removeChild(_hudElement)
    }
    if (_hudStyleElement && _hudStyleElement.parentNode) {
        _hudStyleElement.parentNode.removeChild(_hudStyleElement)
    }
    _hudElement = null
    _hudStyleElement = null
}

function toggleHUD(forceOpen) {
    if (typeof document === 'undefined') return

    if (_hudElement && (forceOpen === false || (forceOpen === undefined && _hudElement.style.display !== 'none'))) {
        _hudElement.style.display = 'none'
        return
    }

    if (!_hudElement) {
        createHUD()
    }

    _hudElement.style.display = 'block'
    updateHUD()
}

function createHUD() {
    _hudElement = document.createElement('div')
    _hudElement.id = 'flash-hud'
    _hudElement.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    z-index: 9999999;
    background: rgba(16, 20, 24, 0.95);
    backdrop-filter: blur(8px);
    color: #e2e8f0;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 11px;
    line-height: 1.5;
    padding: 12px 16px;
    border-radius: 8px;
    border: 1px solid rgba(255,255,255,0.15);
    box-shadow: 0 8px 32px rgba(0,0,0,0.5);
    min-width: 230px;
    user-select: none;
  `

    _hudStyleElement = document.createElement('style')
    _hudStyleElement.textContent = `
    a[data-flash-highlighted="true"] {
      outline: 2px solid #00f0ff !important;
      box-shadow: 0 0 8px rgba(0, 240, 255, 0.4) !important;
      transition: outline 0.15s ease !important;
    }
  `
    const target = document.head || document.documentElement
    if (target) target.appendChild(_hudStyleElement)
    if (document.body) document.body.appendChild(_hudElement)
}

function updateHUD() {
    if (!_hudElement || _hudElement.style.display === 'none') return

    const queue = getQueueStatus()
    const engine = getEngine()
    const isHealthy = isServerHealthy()

    const healthBadge = isHealthy
        ? '<span style="color:#10b981">● Normal</span>'
        : '<span style="color:#ef4444">● Backpressure</span>'

    _hudElement.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:4px">
      <span style="font-weight:bold;color:#38bdf8">⚡ Flash Page v1.4.0</span>
      <span id="flash-hud-close" style="cursor:pointer;color:#94a3b8;font-size:13px;padding:2px 4px">✕</span>
    </div>
    <div>Engine: <span style="color:#f1f5f9">${engine}</span></div>
    <div>Preloaded: <span style="color:#38bdf8;font-weight:bold">${queue.preloadedCount}</span></div>
    <div>Active / Queue: <span style="color:${queue.inflightCount > 0 ? '#38bdf8;font-weight:bold' : '#f1f5f9'}">${queue.inflightCount}</span> / <span style="color:${queue.queueLength > 0 ? '#f59e0b;font-weight:bold' : '#f1f5f9'}">${queue.queueLength}</span></div>
    <div>Server Health: ${healthBadge}</div>
    <div style="margin-top:6px;font-size:9px;color:#64748b">Press Ctrl+Shift+F to toggle</div>
  `

    const closeBtn = _hudElement.querySelector('#flash-hud-close')
    if (closeBtn) {
        closeBtn.onclick = () => toggleHUD(false)
    }
}

function highlightPreloadedAnchor(url) {
    if (typeof document === 'undefined') return
    try {
        const loc = typeof location !== 'undefined' ? location : null
        const urlObj = new URL(url, loc ? loc.href : undefined)
        const anchors = document.querySelectorAll('a')
        anchors.forEach(a => {
            const aHref = getAnchorHref(a)
            if (!aHref) return
            try {
                const aUrl = new URL(aHref, loc ? loc.href : undefined)
                if (aUrl.href === urlObj.href || aUrl.pathname === urlObj.pathname) {
                    a.setAttribute('data-flash-highlighted', 'true')
                }
            } catch {}
        })
    } catch {}
}

let _metricsHistory = []

function getMetrics() {
    return [..._metricsHistory]
}

function resetTelemetry() {
    _metricsHistory = []
}

function initTelemetry() {
    if (typeof window === 'undefined' || typeof performance === 'undefined') return

    const navEntries = performance.getEntriesByType('navigation')
    if (!navEntries || navEntries.length === 0) return

    const nav = navEntries[0]
    const currentUrl = location.href

    try {
        const saved = sessionStorage.getItem('flash_preloads')
        if (saved) {
            let records = []
            try {
                const parsed = JSON.parse(saved)
                if (Array.isArray(parsed)) records = parsed
            } catch {}
            const hit = records.find(r => {
                if (!r || !r.url) return false
                if (r.url === currentUrl) return true
                try {
                    const u1 = new URL(r.url, location.href)
                    const u2 = new URL(currentUrl, location.href)
                    return u1.origin === u2.origin && u1.pathname === u2.pathname && u1.search === u2.search
                } catch {
                    return false
                }
            })

            const wasPrerendered = Boolean(
                (nav && typeof nav.activationStart === 'number' && nav.activationStart > 0) ||
                (typeof document !== 'undefined' && document.prerendering === false && nav && nav.activationStart > 0)
            )
            const activationStart = nav && typeof nav.activationStart === 'number' ? Math.round(nav.activationStart) : 0
            const lcpSavedMs = wasPrerendered
                ? Math.max(250, Math.round(nav.duration || 300))
                : (hit ? 150 : 0)

            const metric = {
                url: currentUrl,
                converted: Boolean(hit),
                transferSize: nav.transferSize || 0,
                duration: Math.round(nav.duration || 0),
                timestamp: Date.now(),
                wasPrerendered,
                activationStart,
                lcpSavedMs,
            }

            _metricsHistory.push(metric)

            const config = getConfig()
            if (typeof config.onMetric === 'function') {
                try { config.onMetric(metric) } catch {}
            }

            dispatchExporters(metric, config)

            if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
                try {
                    window.dispatchEvent(new CustomEvent('flash:metric', { detail: metric }))
                } catch {}
            }
            sessionStorage.removeItem('flash_preloads')
        }
    } catch {}
}

function dispatchExporters(metric, config = getConfig()) {
    if (!metric) return

    if (config.beaconUrl && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        try {
            const loc = typeof location !== 'undefined' ? location.href : undefined
            const parsed = new URL(config.beaconUrl, loc)
            if (['http:', 'https:'].includes(parsed.protocol)) {
                if (!(typeof location !== 'undefined' && location.protocol === 'https:' && parsed.protocol === 'http:')) {
                    navigator.sendBeacon(config.beaconUrl, JSON.stringify(metric))
                }
            }
        } catch {}
    }

    if (typeof config.analytics === 'function') {
        try { config.analytics(metric) } catch {}
    } else if (config.analytics === 'ga4' && typeof window !== 'undefined' && typeof window.gtag === 'function') {
        try {
            window.gtag('event', 'flash_navigation', {
                page_location: metric.url,
                converted: metric.converted,
                was_prerendered: metric.wasPrerendered,
                lcp_saved_ms: metric.lcpSavedMs,
                value: metric.lcpSavedMs,
            })
        } catch {}
    } else if (config.analytics === 'datadog' && typeof window !== 'undefined' && window.DD_RUM && typeof window.DD_RUM.addAction === 'function') {
        try {
            window.DD_RUM.addAction('flash_navigation', metric)
        } catch {}
    } else if (config.analytics === 'sentry' && typeof window !== 'undefined' && window.Sentry && typeof window.Sentry.addBreadcrumb === 'function') {
        try {
            window.Sentry.addBreadcrumb({
                category: 'flash.navigation',
                message: `Flash navigation: ${metric.url} (prerendered: ${metric.wasPrerendered})`,
                data: metric,
                level: 'info'
            })
        } catch {}
    } else if (config.analytics === 'otel') {
        try {
            if (typeof window !== 'undefined') {
                if (window.opentelemetry && typeof window.opentelemetry.trace?.getTracer === 'function') {
                    const tracer = window.opentelemetry.trace.getTracer('flash-page')
                    const span = tracer.startSpan('flash.navigation')
                    span.setAttribute('flash.url', metric.url)
                    span.setAttribute('flash.converted', metric.converted)
                    span.setAttribute('flash.was_prerendered', metric.wasPrerendered)
                    span.setAttribute('flash.lcp_saved_ms', metric.lcpSavedMs)
                    span.setAttribute('flash.duration_ms', metric.duration)
                    span.setAttribute('flash.transfer_size_bytes', metric.transferSize)
                    span.end()
                } else if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
                    window.dispatchEvent(new CustomEvent('otel:span', {
                        detail: {
                            name: 'flash.navigation',
                            attributes: {
                                'flash.url': metric.url,
                                'flash.converted': metric.converted,
                                'flash.was_prerendered': metric.wasPrerendered,
                                'flash.lcp_saved_ms': metric.lcpSavedMs,
                                'flash.duration_ms': metric.duration,
                                'flash.transfer_size_bytes': metric.transferSize
                            }
                        }
                    }))
                }
            }
        } catch {}
    }
}

function recordInitiatedPreload(url) {
    if (!url || typeof url !== 'string') return
    try {
        const raw = sessionStorage.getItem('flash_preloads')
        let list = []
        if (raw) {
            try {
                const parsed = JSON.parse(raw)
                if (Array.isArray(parsed)) list = parsed
            } catch {}
        }
        list.push({ url, time: Date.now() })
        if (list.length > 20) list.shift()
        sessionStorage.setItem('flash_preloads', JSON.stringify(list))
    } catch {}
}

/**
 * React & Next.js hook for Flash Page integration
 * Provides full access to all Flash Page capabilities, status, and telemetry.
 * @param {Partial<import('../flashpage.d.ts').FlashPageConfig>} [config]
 */
function useFlashPage(config = {}) {
    if (typeof window !== 'undefined') {
        init(config)
    }
    return {
        preload,
        destroy,
        get status() { return status() },
        getStatus: status,
        getMetrics,
        toggleHUD,
        isPreloadable,
        isUrlPreloadable,
        predictNextLink,
        recordTransition,
        recordTransition2,
        seedMarkovModel,
        registerServiceWorker,
        preconnectOrigins,
        extractModulePreloads,
        isServerHealthy,
        isEnvironmentEligible,
        setBackpressure,
        get config() { return getConfig() },
    }
}

/**
 * React FlashLink Component Factory / Helper
 * Compatible with React, Preact, and Next.js
 */
function createFlashLink(React) {
    if (!React || typeof React.createElement !== 'function') return null

    const FlashLinkComponent = (props, ref) => {
        const {
            href,
            priority = 'auto',
            asPrerender = false,
            noFlash = false,
            onPointerOver,
            onPointerDown,
            children,
            ...rest
        } = props

        const handlePointerOver = (e) => {
            if (href && !noFlash) preload(href, priority)
            if (typeof onPointerOver === 'function') onPointerOver(e)
        }

        const handlePointerDown = (e) => {
            if (href && !noFlash) preload(href, 'high')
            if (typeof onPointerDown === 'function') onPointerDown(e)
        }

        const linkProps = {
            ...rest,
            ref,
            href,
            onPointerOver: handlePointerOver,
            onPointerDown: handlePointerDown,
        }

        if (asPrerender) {
            linkProps['data-flash-specrules'] = 'prerender'
        }
        if (priority === 'high') {
            linkProps['data-flash-priority'] = 'high'
        }
        if (noFlash) {
            linkProps['data-no-flash'] = ''
        }

        return React.createElement('a', linkProps, children)
    }

    return typeof React.forwardRef === 'function'
        ? React.forwardRef(FlashLinkComponent)
        : FlashLinkComponent
}

/**
 * Standalone React component (created with global React if available)
 */
const FlashLink = typeof window !== 'undefined' && window.React
    ? createFlashLink(window.React)
    : null

/**
 * Vue 3 directive for Flash Page
 * Supports v-flash, v-flash:high, v-flash:low, v-flash:prerender, v-flash:no,
 * and modifiers: v-flash.prerender, v-flash.high, v-flash.noFlash
 */
const vFlash = {
    mounted(el, binding) {
        setupVueElement(el, binding)
    },
    updated(el, binding) {
        setupVueElement(el, binding)
    }
}

function setupVueElement(el, binding) {
    if (!el) return
    const hasSetAttr = typeof el.setAttribute === 'function'
    const modifiers = (binding && binding.modifiers) || {}
    const arg = (binding && binding.arg) || ''

    if (modifiers.noFlash || arg === 'no-flash' || arg === 'no') {
        if (hasSetAttr) el.setAttribute('data-no-flash', '')
        return
    }

    const isHigh = Boolean(modifiers.high || arg === 'high')
    const isLow = Boolean(modifiers.low || arg === 'low')
    const priority = isHigh ? 'high' : isLow ? 'low' : 'auto'

    const targetUrl = binding && typeof binding.value === 'string'
        ? binding.value
        : getAnchorHref(el)

    if (hasSetAttr) {
        if (modifiers.prerender || arg === 'prerender') {
            el.setAttribute('data-flash-specrules', 'prerender')
        } else {
            el.setAttribute('data-flash', '')
        }

        if (isHigh) {
            el.setAttribute('data-flash-priority', 'high')
        }
    }

    if (targetUrl && binding && binding.value) {
        preload(targetUrl, priority)
    }
}

/**
 * Vue 3 & Nuxt 3 composable
 */
function useFlash(config = {}) {
    return useFlashPage(config)
}

/**
 * Svelte 5 action for use:flashAction
 * Usage: <a href="/shop" use:flashAction={{ priority: 'high', prerender: true }}>Shop</a>
 */
function flashAction(node, options = {}) {
    if (!node) return {}

    const isExcluded = () => Boolean(options && (options.noFlash || options.exclude))
    const getTarget = () => (options && options.href) || getAnchorHref(node)
    const getPrio = () => (options && options.priority) || 'auto'

    const setupAttributes = () => {
        if (!node || typeof node.setAttribute !== 'function') return
        if (isExcluded()) {
            node.setAttribute('data-no-flash', '')
        } else {
            if (options && options.prerender) {
                node.setAttribute('data-flash-specrules', 'prerender')
            }
            if (options && options.priority === 'high') {
                node.setAttribute('data-flash-priority', 'high')
            }
        }
    }

    setupAttributes()

    const onHover = () => {
        if (isExcluded()) return
        const url = getTarget()
        if (url) preload(url, getPrio())
    }

    const onDown = () => {
        if (isExcluded()) return
        const url = getTarget()
        if (url) preload(url, 'high')
    }

    node.addEventListener('pointerover', onHover, { passive: true })
    node.addEventListener('pointerdown', onDown, { passive: true })

    return {
        update(newOptions) {
            options = newOptions || {}
            setupAttributes()
        },
        destroy() {
            node.removeEventListener('pointerover', onHover)
            node.removeEventListener('pointerdown', onDown)
        }
    }
}

/**
 * Astro View Transitions Adapter
 * Automatically initializes and synchronizes Flash Page across Astro page swaps
 */
function setupAstroTransitions(config = {}) {
    if (typeof document === 'undefined') return () => {}

    const onPageLoad = () => {
        destroy()
        init(config)
    }

    document.addEventListener('astro:page-load', onPageLoad)

    return () => {
        document.removeEventListener('astro:page-load', onPageLoad)
    }
}

let _isInitialized = false
let _abortController = null

// Re-export public APIs
export {
    isPreloadable,
    isUrlPreloadable,
    getAnchorHref,
    isServerHealthy,
    isEnvironmentEligible,
    setBackpressure,
    getBackpressureUntil,
    setCachedBattery,
    getConfig,
    setConfig,
    resetConfig,
    extractSubresources,
    extractModulePreloads,
    extractExternalOrigins,
    preconnectOrigins,
    recordTransition,
    recordTransition2,
    predictNextLink,
    seedMarkovModel,
    registerServiceWorker,
    toggleHUD,
    getMetrics,
    useFlashPage,
    useFlash,
    flashAction,
    setupAstroTransitions,
    createFlashLink,
    FlashLink,
    vFlash,
}

// Check if running in browser script tag environment and auto-init
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
        init()
    } else {
        document.addEventListener('DOMContentLoaded', () => init(), { once: true })
    }
}

/**
 * Initializes Flash Page with optional configuration
 * @param {Partial<import('../flashpage.d.ts').FlashPageConfig>} [customConfig]
 */
export function init(customConfig = {}) {
    if (_isInitialized) {
        if (customConfig && typeof customConfig === 'object' && Object.keys(customConfig).length > 0) {
            setConfig(customConfig)
        }
        return
    }

    // Merge dataset attributes from document.body/currentScript and global window.flashPageConfig
    const datasetConfig = typeof document !== 'undefined' ? parseDatasetConfig() : {}
    const globalConfig = (typeof window !== 'undefined' && window.flashPageConfig && typeof window.flashPageConfig === 'object') ? window.flashPageConfig : {}
    setConfig({ ...datasetConfig, ...globalConfig, ...customConfig })

    if (typeof window === 'undefined' || typeof document === 'undefined') return

    if (!isEnvironmentEligible()) {
        logDebug('Flash Page aborted: Environment not eligible (Data Saver, slow connection, or battery constraint).')
        return
    }

    _isInitialized = true
    _abortController = new AbortController()
    const { signal } = _abortController

    setupEngine()
    isolateHeatmaps()
    setupEventListeners(signal, onPreloadRequest, toggleHUD)
    setupViewportAndDynamicObserver(signal, onPreloadRequest)
    initTelemetry()
    initMarkovModel(onPreloadRequest, signal)

    onQueueChange(() => updateHUD())

    const config = getConfig()
    if (config.hud) {
        toggleHUD(true)
    }
    if (config.serviceWorker) {
        registerServiceWorker('/flashpage.sw.js')
    }

    // Global instance
    window.flashPage = {
        init,
        preload,
        destroy,
        getMetrics,
        status,
        toggleHUD,
        recordTransition,
        recordTransition2,
        predictNextLink,
        seedMarkovModel,
        registerServiceWorker,
        preconnectOrigins,
        extractModulePreloads,
        isPreloadable,
        isUrlPreloadable,
        isServerHealthy,
        isEnvironmentEligible,
        setBackpressure,
        get config() { return getConfig() },
    }

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        try {
            window.dispatchEvent(new CustomEvent('flash:ready', { detail: { status: status() } }))
        } catch {}
    }
    logDebug('Flash Page v1.4.0 initialized with engine:', getEngine())
}

/**
 * Cleanly destroys Flash Page: removes event listeners, disconnects observers, clears queues.
 */
export function destroy() {
    if (_abortController) {
        _abortController.abort()
        _abortController = null
    }

    resetInputState()
    resetViewportObservers()
    resetQueue()
    resetEngine()
    resetHUD()
    resetTelemetry()
    resetSubresources()

    _isInitialized = false
    resetConfig()
    logDebug('Flash Page destroyed and cleaned up.')
}

/**
 * Programmatically preloads a URL
 * @param {string} url
 * @param {'auto' | 'high' | 'low'} [priority='auto']
 */
export function preload(url, priority = 'auto') {
    if (!url || hasPreloaded(url)) return
    if (!isEnvironmentEligible()) return
    if (!isUrlPreloadable(url)) return

    onPreloadRequest(url, priority)
}

function onPreloadRequest(url, priority = 'auto') {
    enqueuePrefetch(url, priority, (htmlText) => {
        prewarmSubresources(htmlText)
    })
    recordInitiatedPreload(url)
    highlightPreloadedAnchor(url)
}

/**
 * Returns current status of Flash Page
 */
export function status() {
    const queue = getQueueStatus()
    return {
        initialized: _isInitialized,
        engine: getEngine(),
        preloadedCount: queue.preloadedCount,
        inflightCount: queue.inflightCount,
        queueLength: queue.queueLength,
        effectiveConcurrency: queue.effectiveConcurrency,
        isHealthy: isServerHealthy(),
        backpressureUntil: getBackpressureUntil(),
        config: { ...getConfig() },
    }
}
