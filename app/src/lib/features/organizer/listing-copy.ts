/**
 * The text about the public list of organizers on openpb.org (frontend#512, backend ADR 0124):
 * the button on "Your organizers" and its dialog. `organizer` is the organizer's name and `code` its
 * OPEN Code.
 *
 * Listing makes a name public that may be a person's, so the dialog says so before anything is sent.
 * The public list has organizers only, so no text promises a place for an app.
 */
import { failureAdvice, type AppError, type AppErrorKind } from '#lib/api/index.js';
import { platformsProblem } from './platforms-copy.js';

/** The public list on openpb.org. Matches the page's canonical address. */
export const ORGANIZER_LIST_URL = 'https://openpb.org/organizers/';
export const SEE_THE_LIST = 'See the list';

export const LIST_ORGANIZER = 'List on openpb.org';
export const TAKE_OFF_ORGANIZER = 'Take off openpb.org';

/** What the dialog asks, what will change, its button, and what the toast says after. */
export type ListingText = {
	title: string;
	means: string[];
	action: string;
	done: string;
	doneMeans: string;
};

export const listText = (organizer: string, code: string): ListingText => ({
	title: `List ${organizer} on openpb.org?`,
	means: [
		`Anyone can then see the name ${organizer} and its OPEN Code, ${code}, on openpb.org, without signing in.`,
		'Anyone who sees that code on a match can then find the name. If the name is yours, it names you.',
		'You must be 18 or older to list an organizer. Any admin can take it off at any time.'
	],
	action: 'List organizer',
	done: 'Listed on openpb.org',
	doneMeans: `${organizer} shows there within a few minutes.`
});

export const takeOffText = (organizer: string): ListingText => ({
	title: `Take ${organizer} off openpb.org?`,
	means: [
		'Its name and OPEN Code come off the public list, usually within a few minutes.',
		'An admin aged 18 or older can list it again.'
	],
	action: 'Take off',
	done: 'Taken off openpb.org',
	doneMeans: `${organizer} is gone from the list within a few minutes.`
});

export const LISTING_TWO_FACTOR_TITLE = 'Turn on two-factor sign-in to change the listing.';

/** After a sent change with no clear answer. The backend may have made it. */
export const listingUnclear = (kind: AppErrorKind) =>
	`We can't tell if that worked. ${failureAdvice(kind)}`;

export const listingUnverified = (organizer: string) =>
	`OPEN must verify ${organizer} before it can be listed.`;
export const listingNotAllowed = (organizer: string) =>
	`You can't change the listing of ${organizer} right now. You may not be an admin any more. If you became one lately, you may have to wait.`;

/** Why a change of the listing did not go through. */
export function listingProblem(error: AppError, organizer: string): string {
	if (error.code === 'listing_age')
		return 'You must be 18 or older to list an organizer. OPEN goes by the birth month and year in your player profile.';
	if (error.code === 'listing_unverified') return listingUnverified(organizer);
	return platformsProblem(error, listingNotAllowed(organizer));
}
