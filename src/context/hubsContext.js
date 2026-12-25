import { createContext } from 'react'

// The "hubs" list of latest.json: the products that have a "price in all of Serbia"
// page (slug, slugEn, sr, en, gen, category, names). Own file for the same reason as
// freshnessContext.js.
export const HubsContext = createContext([])

// Fetching the data again past the HTTP cache, once, when a page finds the list of groups
// without the group it was asked for (a copy of the data older than the code).
//   refresh()  starts it;  state: 'idle' | 'running' | 'done'
export const HubsRefreshContext = createContext({ refresh: null, state: 'idle' })
