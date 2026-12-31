/*! Flash Page: Path History & Speculative Navigation */

import { getConfig, logDebug } from './config.js'
import { isPreloadable, getAnchorHref } from './guards.js'

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
let _memStorage = {}
let _dbPromise = null

export function resetMarkovState() {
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

export function seedMarkovModel(seeds) {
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

export function initMarkovModel(onPreloadRequest, signal = null) {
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

export function recordTransition(fromPath, toPath) {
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

export function recordTransition2(fromPath1, fromPath2, toPath) {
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

export function predictNextLink(fromPath, prevPath = null) {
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
