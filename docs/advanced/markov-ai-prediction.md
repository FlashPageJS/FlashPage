# Markov AI Trajectory Navigation (Predictive Intelligence 2.0)

Flash Page includes a lightweight, client-side **Markov Chain Navigation Model** that learns user browsing habits in real-time, predicting and warming the next destination during browser idle time.

In v1.3.0, Flash Page introduces **Predictive Intelligence 2.0**, adding 2nd-order Markov sequence prediction, IndexedDB persistence, and tampered storage sanitization.

---

## 1. Mathematical Foundation

### First-Order Markov Chains
A standard discrete-time first-order Markov chain models systems where the probability of transitioning to state $S_{t+1}$ depends solely on the current state $S_t$:

$$P(S_{t+1} = B \mid S_t = A)$$

When visitors browse your website, Flash Page tracks sequential transitions:
1. Visitor navigates from `/products` to `/cart`.
2. Flash Page increments the transition count: `matrix['/products']['/cart'] += 1`.
3. When another visitor lands on `/products`, the engine inspects the matrix during idle time (`requestIdleCallback`).
4. If a destination surpasses confidence thresholds, Flash Page pre-warms it before cursor interaction begins.

### Second-Order Markov Chains (Predictive Intelligence 2.0)
Many user journeys depend on where the visitor arrived from. For example:
* `/home` -> `/pricing` -> `/signup` (high probability)
* `/docs` -> `/pricing` -> `/enterprise-contact` (high probability)

A second-order Markov chain calculates transition probabilities conditioned on both the current state and the preceding state:

$$P(S_{t+1} = C \mid S_t = B, S_{t-1} = A)$$

Flash Page records these transitions using:
```typescript
function recordTransition2(fromPath1: string, fromPath2: string, toPath: string): void
```
The composite sequence key `${fromPath1} > ${fromPath2}` tracks the probability distribution of `toPath`.

When predicting the next destination, `predictNextLink(currentPath, priorPath)` evaluates 2nd-order sequences first:
* If a 2nd-order sequence has at least **2 historical transitions** and a confidence ratio of $\ge 60\%$, the predicted URL is returned immediately.
* If no confident 2nd-order sequence exists, it falls back to 1st-order Markov modeling (requiring at least **3 visits** and $\ge 60\%$ probability).

---

## 2. Storage Persistence Options (`markovPersistence`)

Flash Page supports three distinct storage persistence backends via `markovPersistence`:

| Mode | Configuration | Storage Mechanism | Lifetime |
| :--- | :--- | :--- | :--- |
| **Session** *(default)* | `markovPersistence: 'session'` | `localStorage` + `sessionStorage` | Persists across page navigations in the current browser session. |
| **IndexedDB** | `markovPersistence: 'indexeddb'` | IndexedDB (`flash_page_db` -> `markov_store`) | Long-term cross-session persistence across browser restarts. |
| **Memory** | `markovPersistence: 'memory'` | Volatile JavaScript heap | Cleared whenever the page is refreshed or closed. |

### Configuration Example:
```javascript
import { init } from 'flash-page'

init({
    markov: true,
    markovPersistence: 'indexeddb'
})
```
Or via HTML dataset attribute:
```html
<script type="module" src="/js/flashpage.min.js" data-flash-markov-persistence="indexeddb"></script>
```

---

## 3. Idle-Time Execution (`requestIdleCallback`)

To ensure the Markov model never competes with user interactions or critical rendering tasks, predictions run exclusively when the browser main thread is idle:

```javascript
const requestIdle = window.requestIdleCallback || ((cb) => setTimeout(cb, 200))

requestIdle(() => {
    const predictedPath = predictNextLink(currentPath, prevPath)
    if (predictedPath) {
        // Pre-warm anchor at low priority
        onPreloadRequest(predictedUrl, 'low')
    }
})
```

Predicted links enter the queue at **Low Priority**, ensuring that any subsequent mouse, touch, or keyboard gesture immediately preempts the background task.

---

## 4. Strict Memory Capping & Dimension Bounds

To guarantee negligible storage footprint and prevent unbounded memory growth:
* **Source Path Ceiling:** Capped at a maximum of **50 distinct source paths** (using FIFO recycling for oldest paths).
* **Destination Ceiling:** Capped at a maximum of **5 destinations** per source path (pruning the weakest transition count when exceeded).
* **Count Cap:** Transition counts are capped at **100,000** to prevent numeric overflow.
* **Storage Footprint:** The entire matrix occupies less than **1 KB** of client storage.
* **Zero External Telemetry:** All training and inference execute 100% locally on the client.

---

## 5. Tampered Storage & Prototype Pollution Sanitization

When loading matrices from `localStorage` or `IndexedDB`, Flash Page runs `sanitizeMatrix()`:
* **Prototype Pollution Immunity:** Strips forbidden keys (`__proto__`, `constructor`, `prototype`).
* **Numeric Sanitization:** Verifies counts are positive finite numbers; discards `NaN`, `Infinity`, and negative values.
* **Structure Validation:** Ensures parsed payloads are plain objects and not arrays or primitives.

---

## 6. Server-Seeded Markov Priors (`markovSeeds`)

To eliminate the cold-start gap for first-time visitors, Flash Page v1.4.0 supports seeding initial 1st-order and 2nd-order transition probabilities from your backend or a same-origin JSON endpoint:

```javascript
init({
    markov: true,
    markovSeeds: {
        '/': { '/pricing': 15, '/docs': 6 },
        '/ > /pricing': { '/signup': 10 }
    }
})
```
Or via a same-origin JSON endpoint on HTML dataset attributes:
```html
<script type="module" src="/js/flashpage.min.js" data-flash-markov-seeds="/markov-seeds.json"></script>
```
* **Non-Destructive Merge:** Seeds only populate paths that have no local user-observed history yet and never evict existing user transitions.
* **Security:** Seed payloads are sanitized (`sanitizeMatrix()`), key lengths are bounded to 512 chars, remote fetches are restricted to same-origin `http:`/`https:` URLs, and response bodies are capped at 128 KB.

---

## 7. Programmatic Querying & APIs

You can query predictions, seed priors, and record custom transitions programmatically:

```javascript
import { predictNextLink, recordTransition, recordTransition2, seedMarkovModel } from 'flash-page'

// 1. Seed cold-start priors
seedMarkovModel({
    '/onboarding/step-1': { '/onboarding/step-2': 12 }
})

// 2. Record custom multi-step transition
recordTransition2('/onboarding/step-1', '/onboarding/step-2', '/onboarding/step-3')

// 2. Query prediction using current and previous path
const nextRoute = predictNextLink(location.pathname, sessionStorage.getItem('flash_last_path'))
if (nextRoute) {
    console.log(`[Flash Page AI] Next predicted route: ${nextRoute}`)
}
```

To disable the Markov model entirely:
```javascript
init({ markov: false })
```
Or in HTML:
```html
<script type="module" src="/js/flashpage.min.js" data-flash-no-markov></script>
```
