/**
 * Simple view (frontend#757, `plans/simple-view/plan.md`): bigger text, bigger buttons and fewer
 * choices, chosen on this device.
 *
 * - `SIMPLE_VIEW_RELEASED` (in `flag.ts`) is true since frontend#764, so every build offers it.
 *   Code reads `simpleViewOffered`; a test that needs it hidden mocks the flag module.
 * - `simpleView.active` says whether it is showing: offered and turned on. Simple pages read only
 *   this. `turnOn()` and `turnOff()` change it, from the Display section in Settings or any page.
 * - `UseStandardView` is the large "Use the standard view" button, the way back from any Simple
 *   page.
 * - `SimpleHome` is Home in Simple view (frontend#759): the greeting, a waiting match, the
 *   ratings, Record a match, Find a player, the player's clubs, Get help, and the way back. The Home
 *   route loads it with `loadSimpleHome` while `simpleView.active` is true.
 * - `SimpleRecord` is Record a match in Simple view (frontend#761): the record form's own state,
 *   checks, draft and offline queue (`RecordForm`), with its steps ("Other rules", "Someone else",
 *   "Send this match?", the same-teams question and the endings) in the browser's history
 *   (`page.state.simpleRecord`). The record route renders it inside its own code gate, keyed on the
 *   player's code, while `simpleView.active` is true.
 * - `SimpleHelp` is Get help in Simple view (frontend#763), at `/help`: the help address, Write an
 *   email and Copy, then three common questions. The route opens it only while Simple view is
 *   showing, and sends the standard view to Settings.
 * - `SimplePlayerView` is a player's page in Simple view (frontend#762): the name, the place, the
 *   current ratings as Simple Home shows them, then the way to compare and Find another player.
 *   Pass the `code` and the route's `pageOwner`, so your own code is the preview. It lives here,
 *   not in players, because it uses `UseStandardView` and this feature already uses players.
 * - The choice is `localStorage` `simple-view` = `on`, removed when off.
 * - `SimpleViewNote` is the note on the standard Home (frontend#764): "Want bigger text and
 *   buttons?", Turn on Simple view and No thanks. It shows while `simpleView.noteShown`. No thanks
 *   and `turnOn()` store `localStorage` `simple-view-note` = `dismissed`, so it does not come back.
 */
export { SIMPLE_VIEW_RELEASED, simpleViewOffered } from './flag.js';
export {
	SIMPLE_VIEW_NOTE_STORAGE_KEY,
	SIMPLE_VIEW_STORAGE_KEY,
	SimpleView,
	simpleView,
	type SimpleViewDevice
} from './simple-view.svelte.js';
export { default as SimpleViewSetting } from './simple-view-setting.svelte';
export { default as SimpleViewNote } from './simple-view-note.svelte';
/** In place of `SimpleHome` when its code didn't load. */
export { default as SimpleHomeProblem } from './simple-home-problem.svelte';
/** `SimpleHome`, for `Late`: only a player in Simple view downloads it (frontend#993). */
export const loadSimpleHome = () => import('./simple-home.svelte');
export { default as SimpleRecord } from './simple-record.svelte';
export type { SimpleRecordStep } from './simple-record.js';
export { default as SimpleHelp } from './simple-help.svelte';
export { default as SimplePlayerView } from './simple-player-view.svelte';
export { default as UseStandardView } from './use-standard-view.svelte';
