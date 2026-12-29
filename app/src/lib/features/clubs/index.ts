/**
 * A club admin's pages (frontend#518). The only file other code imports from this feature. It uses
 * `features/organizer`, whose pages are of the same kind, and never the other way.
 *
 * - `ClubsSection`: the last section of Organize (`/organizer`), the account's clubs with the way to
 *   create one.
 * - `CreateClub`: the `/clubs/new` page body, for any signed-in player. `CREATE_CLUB` and its hint
 *   name the Settings row that links to it.
 * - `ManageClubPage`: the `/clubs/{code}/manage` page body, for the club's admins: the profile with
 *   its edit, and the way to its organizers and admins.
 *   `CLUB_LOADING` is what `/clubs/{code}` says while it sends an admin on to it.
 * - `ClubOrganizersPage` and `ClubAdminsPage`: `/clubs/{code}/organizers` and `/clubs/{code}/admins`.
 * - `AcceptClubInvite`: the card of `/clubs/invites/{key}`, the link in an invite's email. Only a press
 *   accepts.
 *
 * Display only: the backend decides who may manage a club, and answers 403 or 404 otherwise.
 */
export { default as ClubsSection } from './components/clubs-section.svelte';
export { default as CreateClub } from './components/create-club.svelte';
export { default as ManageClubPage } from './components/manage-club-page.svelte';
export { default as ClubOrganizersPage } from './components/club-organizers-page.svelte';
export { default as ClubAdminsPage } from './components/club-admins-page.svelte';
export { default as AcceptClubInvite } from './components/accept-club-invite.svelte';
export { CLUB_LOADING, CREATE_CLUB, CREATE_CLUB_HINT } from './copy.js';
