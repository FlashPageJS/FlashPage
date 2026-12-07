/*! Flash Page: Service Worker Registration Helper */

import { getConfig, logDebug } from './config.js'

export async function registerServiceWorker(swPath = '/flashpage.sw.js', options = {}) {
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
