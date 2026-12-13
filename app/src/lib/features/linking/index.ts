/**
 * Log in with OPEN (frontend#520, backend ADR 0115): a platform asks to link a player's account,
 * and the player allows it or not. The only file other code imports from this feature.
 *
 * - `LinkConsent`: `/link/consent`, who asks, for what, and Allow or Don't allow.
 * - `linkHandle(raw)`: the request's handle from the address, or null when it can't be one.
 * - `ContinueLinking`: `/link/continue`, for a signed-in player the backend sent to sign in.
 * - `ConnectedApps` (frontend#277, backend ADR 0117): the apps the player linked, and removing one,
 *   at `/profile/connected-apps`. Mount a new one for another account.
 */
export { default as ConnectedApps } from './components/connected-apps.svelte';
export { default as ContinueLinking } from './components/continue-linking.svelte';
export { default as LinkConsent } from './components/link-consent.svelte';
export { linkHandle } from './link-values.js';
