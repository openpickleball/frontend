/**
 * Organizer reports: a player reports an Event's organizer to OPEN Moderators, who decide
 * whether it stays verified (backend#271). The only file other code imports from this feature.
 *
 * - `ReportOrganizer`: the match page's "Event organizer" section, for a match with an Event. A
 *   member of the Event's organizer who may settle the match sees the match page's "Settle this
 *   dispute" section instead, from `features/matches`. Pass
 *   the match's `event` (its name and its organizer's code) and the match code. The dialog asks
 *   for one reason (`OrganizerReportReason`, no free text) and sends
 *   `POST /api/v1/organizers/{code}/reports` through `reportOrganizer`.
 * - The answers: 201 sent, 409 the account already has an open report on this organizer, 404
 *   the organizer is not verified now (or the account has no player). Each is final: the
 *   section says where things stand and drops the button for the rest of the visit to that match,
 *   held in memory only. A 429 (with its wait), a 401, a 403 `mfa_required`, a 403
 *   `agreements_required` (it points to the notice at the top), a lost connection or any other
 *   failure keeps the dialog open with an alert, so the player can try again.
 * - `ReportSection`: the section, its dialog and all of the above, for another kind of report. It gets
 *   its texts (`ReportTexts`), what it is about and its send from the caller. `ReportClub` in
 *   `features/clubs` uses it.
 * - The organizer is never named. `MatchOut.event` has only its code, which is sent and never
 *   shown. The backend never tells the organizer who reported it.
 * - Display only: the backend decides who may report and keeps the reporter from the organizer.
 */
export { default as ReportSection } from './components/report-section.svelte';
export type { ReportTexts } from './copy.js';
export { default as ReportOrganizer } from './components/report-organizer.svelte';
export { reportOrganizer, type OrganizerReport, type OrganizerReportReason } from './services.js';
