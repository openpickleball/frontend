/**
 * A club's page for every signed-in player (frontend#993), and its admins' pages (frontend#518). The only file other code imports from this feature. It uses
 * `features/organizer`, whose pages are of the same kind, and never the other way.
 *
 * - `ClubsSection`: the last section of Organize (`/organizer`), the account's clubs with the way to
 *   create one.
 * - `CreateClub`: the `/clubs/new` page body, for any signed-in player. `CREATE_CLUB` and its hint
 *   name the Settings row that links to it.
 * - `ClubPage`: the `/clubs/{code}` page body: the club with its picture, join and leave, the home club, its link to
 *   share, the way to its admin page for an admin, its rankings, its members, its matches, and the report
 *   for everyone else. It takes the `FormatPick` for the rankings, which the route keeps in the address.
 * - `YourClubs`: the last section of the player's own Home, the clubs they are in. `MyClubs` reads them,
 *   for it and for Simple Home, which has links of its own with `YOUR_HOME_CLUB` and `YOUR_CLUB`.
 * - `ManageClubPage`: the `/clubs/{code}/manage` page body, for the club's admins: the profile with
 *   its edit, the picture, and the way to its organizers and admins.
 * - `ClubOrganizersPage` and `ClubAdminsPage`: `/clubs/{code}/organizers` and `/clubs/{code}/admins`.
 * - `AcceptClubInvite`: the card of `/clubs/invites/{key}`, the link in an invite's email. Only a press
 *   accepts.
 *
 * Display only: the backend decides who may manage a club, and answers 403 or 404 otherwise.
 */
export { default as ClubsSection } from './components/clubs-section.svelte';
export { default as CreateClub } from './components/create-club.svelte';
export { default as ClubPage } from './components/club-page.svelte';
export { default as ManageClubPage } from './components/manage-club-page.svelte';
export { default as ClubOrganizersPage } from './components/club-organizers-page.svelte';
export { default as ClubAdminsPage } from './components/club-admins-page.svelte';
export { default as AcceptClubInvite } from './components/accept-club-invite.svelte';
export { default as YourClubs } from './components/your-clubs.svelte';
export { MyClubs } from './my-clubs.svelte.js';
export { CREATE_CLUB, CREATE_CLUB_HINT } from './copy.js';
export { YOUR_CLUB, YOUR_HOME_CLUB } from './your-clubs-copy.js';
