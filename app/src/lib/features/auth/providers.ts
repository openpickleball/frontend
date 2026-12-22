/**
 * The providers a player can sign in with. Empty until one is live: frontend#766 and frontend#767
 * each add their entry. A provider shows only when it is in this list and the backend offers it.
 *
 * `origins` are the addresses the sign-in form is sent on to. Chrome checks each redirect after a
 * form post against the page's `form-action`, so `src/csp.ts` takes them from here.
 *
 * Keep this file without imports and without `__API_MOCKS__`: `src/csp.ts` loads it in node.
 */
export type KnownProvider = { id: string; origins: readonly string[] };

export const PROVIDERS: readonly KnownProvider[] = [];
