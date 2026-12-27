import type { HistoryRouterProps, To } from 'react-router'

type History = HistoryRouterProps['history']

// Why: re-clicking a nav control for the already-open URL pushed a duplicate
// history entry, so Back needed one click per duplicate re-click; dropping
// those pushes keeps one entry per page
// (e2e-tests/local/history-dedupe.local.e2e.ts).
export function dropSameUrlPush(base: History): History {
  // Note: delegate via Object.create instead of spreading — location/action
  // are live getters on the base instance, and a spread would freeze a stale
  // snapshot at wrap time.
  const history: History = Object.create(base)
  history.push = (to: To, state?: unknown) => {
    if (base.createHref(to) === base.createHref(base.location)) return
    base.push(to, state)
  }
  return history
}
