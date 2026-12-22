/**
 * The Community page (`ROUTES.community`, frontend#794): charts about OPEN as a whole, never about
 * one player.
 *
 * To add a stat, write one component and add it as one line at the end of `community-page.svelte`.
 * It brings its own `Section`, its own read, its own loading, empty, sparse and error states, and
 * at most one Demonstration label. There is no registry and no shared loader, so a failure of one
 * stat never hides another. `prediction-results.svelte` is the pattern, or `match-charts.svelte` for
 * several charts from one read, and `StatRead` is the read. When the first stat that counts OPEN's
 * players shows, change the page's intro, `/community-stats` and Profile visibility. Each new stat
 * also changes the sentence in `community-link.svelte`.
 *
 * This feature may use `features/players`, never the other way.
 */
export { default as CommunityLink } from './community-link.svelte';
export { default as CommunityPage } from './community-page.svelte';
