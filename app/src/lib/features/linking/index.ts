/**
 * Log in with OPEN (frontend#520, backend ADR 0115): a platform asks to link a player's account,
 * and the player allows it or not. The only file other code imports from this feature.
 *
 * - `ContinueLinking`: `/link/continue`, for a signed-in player the backend sent to sign in.
 */
export { default as ContinueLinking } from './components/continue-linking.svelte';
