/**
 * Every string the Platforms page shows (frontend#519): `/organizer/platforms/[code]` and the "Your
 * organizers" section on Organize. `platform` is a platform's name and `organizer` the organizer's.
 *
 * Don't promise more than the backend says (its ADR 0118). An approved platform may only be allowed
 * to read, and acts only while the organizer is verified. One with its own approval can still send
 * matches that name no Event, so a removal is always about this organizer.
 */
import type { AppError, AppErrorKind, OpenComponents } from '#lib/api/index.js';
import { loadFailedText, waitText } from '#lib/api/index.js';
import type { BadgeVariant } from '#lib/ui/badge/index.js';
import { tooManyRequests } from './copy.js';

export const YOUR_ORGANIZERS_TITLE = 'Your organizers';
/** A club allows an organizer by this code. Every member sees it here; the listing dialog names it too. */
export const openCodeLine = (code: string) => `OPEN Code: ${code}`;

export const PLATFORMS_TITLE = 'Platforms';
export const PLATFORMS_LOADING = 'Loading the platforms…';
export const platformsIntro = (organizer: string) =>
	`Platforms are software that can act for ${organizer} on OPEN. These are the ones ${organizer} owns or gave access.`;
export const platformsEmpty = (organizer: string) => `No platform has access for ${organizer}.`;
export const platformsEmptyHint = (organizer: string) =>
	`A platform shows here when an admin grants it access, or when ${organizer} owns it.`;
export const platformsLoadFailed = (kind: AppErrorKind) => loadFailedText(kind, 'these platforms');
export const platformsNotShown = (organizer: string) =>
	`We can't show you the platforms of ${organizer}. If you joined lately, you may have to wait before you can see them.`;
export const PLATFORMS_TRY_AGAIN = 'Try again';

export const CLIENT_ID = 'Client ID';
export const ownedBy = (organizer: string) => `Owned by ${organizer}`;
export const grantedOn = (date: string) => `Granted ${date}`;

/** Each status: its tag, and why the platform can't send matches. `active` says no more than that. */
export const PLATFORM_STATUS: Record<
	OpenComponents['schemas']['ApplicationStatus'],
	{ label: string; variant: BadgeVariant; why: string | null }
> = {
	active: { label: 'Approved', variant: 'confirmed', why: null },
	pending: {
		label: 'Not approved yet',
		variant: 'pending',
		why: "It can't send matches, because OPEN hasn't approved it."
	},
	suspended: {
		label: 'Suspended',
		variant: 'warning',
		why: "It can't send matches, because OPEN suspended it."
	},
	revoked: {
		label: 'Revoked',
		variant: 'voided',
		why: "It can't send matches, because OPEN took its approval away for good."
	}
};

export const PLATFORMS_TWO_FACTOR_TITLE = 'Turn on two-factor sign-in to see platforms.';
export const PLATFORMS_TWO_FACTOR_TEXT =
	'Organizer members need two-factor sign-in, because they act for everyone in their events.';

// The grant.

export const GRANT_TITLE = 'Grant access';
export const GRANT_SUBMIT = 'Grant access';
export const CLIENT_ID_HINT = 'The platform gives you its client ID.';
export const CLIENT_ID_MAX = 255;
/** `inTrial`: nobody but the players and OPEN confirms a match for the organizer until it ends. */
export const grantMeans = (organizer: string, inTrial: boolean): string[] => [
	`With access, a platform can act for ${organizer}. If OPEN approved it to send matches, it can add and confirm matches in the Events of ${organizer}, and correct or void the ones it sent.`,
	...(inTrial
		? [
				`${organizer} is in its trial, so a platform can't confirm a match for it yet. A match counts once a player on each team confirms it, or an OPEN moderator releases it.`
			]
		: []),
	'Access starts at once. Only enter a client ID that you got from the platform itself.'
];
export const grantByAdmin = (organizer: string) =>
	`An admin of ${organizer} grants a platform access and removes it.`;
export const grantNeedsVerification = (organizer: string) =>
	`OPEN must verify ${organizer} before you can grant a platform access.`;
export const grantedNotice = (platform: string, organizer: string) =>
	`${platform} now has access for ${organizer}.`;
export const GRANTED_CHECK =
	"Check that this is the platform you meant. If it isn't, remove its access below.";

export const ENTER_CLIENT_ID = 'Enter the client ID.';
export const CLIENT_ID_TOO_LONG = `Keep the client ID to ${CLIENT_ID_MAX} characters or fewer.`;
/** One text for every cause: the backend never says which applies. */
export const CLIENT_ID_REFUSED =
	"This client ID can't be granted. Check it with the platform. OPEN must have approved the platform first.";
export const alreadyListed = (organizer: string) =>
	`This platform is already listed for ${organizer}.`;
export const grantNotAllowed = (organizer: string) =>
	`You can't grant access for ${organizer} right now. You may not be an admin any more, or ${organizer} may not be verified any more. If you became an admin lately, you may have to wait.`;

// The removal.

export const REMOVE_ACCESS = 'Remove access';
export const removeTitle = (platform: string) => `Remove access for ${platform}?`;
export const removeMeans = (platform: string, organizer: string) =>
	`${platform} can't send or change matches for ${organizer} any more. Matches already recorded stay. It can only act for ${organizer} again if an admin grants it again.`;
/**
 * The organizer owns it too. It can't be granted again while that is so, so this doesn't offer it,
 * and it may be suspended or the organizer not verified, so this doesn't say that it can act.
 */
export const removeMeansOwned = (platform: string, organizer: string) =>
	`This removes the grant only. ${organizer} still owns ${platform}, and removing the grant doesn't change what it can do as ${organizer}'s own platform. Matches already recorded stay.`;
export const removedNotice = (platform: string, organizer: string) =>
	`${platform} no longer has access for ${organizer}.`;
export const removedNoticeOwned = (platform: string, organizer: string) =>
	`The grant for ${platform} is removed. ${organizer} still owns it.`;
export const removeNotAllowed = (platform: string, organizer: string) =>
	`You can't remove access for ${platform} right now, so it still has it. You may not be an admin of ${organizer} any more. If you became one lately, you may have to wait.`;

/** Why a grant, a removal or a read did not go through. `notAllowed` is for a plain 403 or a 404. */
export function platformsProblem(error: AppError, notAllowed: string): string {
	if (error.kind === 'throttled') return tooManyRequests(waitText(error.retryAfter ?? null));
	const refused = error.kind === 'forbidden' && error.code === 'forbidden';
	return refused || error.kind === 'not_found' ? notAllowed : error.message;
}
