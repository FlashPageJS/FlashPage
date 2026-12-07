/**
 * Flash Page Next.js & Vercel Edge Middleware
 * 
 * Injects Speculation-Rules HTTP header and security headers at the Vercel Edge.
 * Allows browsers supporting Speculation Rules to prefetch and prerender high-intent pages
 * before client JavaScript bundles finish downloading.
 * 
 * Usage:
 * Place this file or import its logic in your Next.js `middleware.js` or `middleware.ts`.
 */

export function flashPageEdgeMiddleware(request) {
    const { pathname } = request.nextUrl || new URL(request.url)
    const accept = request.headers.get('accept') || ''

    // Skip static assets, Next internals, and API endpoints
    if (
        pathname.startsWith('/_next') ||
        pathname.startsWith('/api') ||
        pathname.includes('.') ||
        !accept.includes('text/html')
    ) {
        return null
    }

    // Determine user status (e.g., guest vs logged-in user via cookie)
    const hasAuthCookie = request.cookies.has('session') || request.cookies.has('token')

    // For Next.js NextResponse
    // import { NextResponse } from 'next/server'
    // const response = NextResponse.next()

    const headers = new Headers()

    // Deliver Speculation Rules JSON endpoint via standard HTTP header
    headers.set('Speculation-Rules', '"/speculationrules.json"')

    // If guest user, allow eager prefetching; if logged-in, enforce conservative prefetching
    if (hasAuthCookie) {
        headers.set('X-Flash-Speculation-Profile', 'conservative')
    } else {
        headers.set('X-Flash-Speculation-Profile', 'eager')
    }

    return headers
}

export default function middleware(request) {
    const headers = flashPageEdgeMiddleware(request)
    if (!headers) return undefined

    // When used in Next.js:
    // const response = NextResponse.next({ request: { headers: request.headers } })
    // headers.forEach((value, key) => response.headers.set(key, value))
    // return response
    return headers
}
