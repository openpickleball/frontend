/**
 * The Community page (`ROUTES.community`, frontend#794): charts about OPEN as a whole. No chart
 * names a player. Some count OPEN's players, and some count matches.
 *
 * To add a stat, write one component and add it as one line at the end of `community-page.svelte`.
 * It brings its own `Section`, its own read, its own loading, empty, sparse and error states, and
 * at most one Demonstration label. There is no registry and no shared loader, so a failure of one
 * stat never hides another. `prediction-results.svelte` is the pattern, `match-charts.svelte` for
 * several charts from one read (`rating-groups.svelte` when they also follow the pick,
 * `live-predictions.svelte` when each also has a method to print), or
 * `rating-spread.svelte` for one that also reads something of the player's own, and `StatRead` is
 * the read. A stat that covers one format follows the page's `pick`.
 * Each new stat changes the sentence in `community-link.svelte`, and one that counts OPEN's players
 * also changes `/community-stats` and Profile visibility, which say what is counted today.
 *
 * This feature may use `features/players`, never the other way.
 */
export { default as CommunityLink } from './community-link.svelte';
export { default as CommunityPage } from './community-page.svelte';
