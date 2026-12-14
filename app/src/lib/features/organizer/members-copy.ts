/**
 * Every string about an organizer's name, members and invites (frontend#517): Rename on "Your
 * organizers", `/organizer/members/[code]` and `/organizer/invites/[key]`. `organizer` is the
 * organizer's name and `member` what a member is called: their name, or their OPEN Code.
 *
 * Two things the copy must not do. It never says or hints whether an invited address has an
 * account, is a member or was invited before. And it never says who is waiting as a new member, or
 * for how long, because no answer of the backend does.
 */
import type { AppError } from '#lib/api/index.js';
import { ORGANIZER_NAME_MAX } from './copy.js';
import { platformsProblem } from './platforms-copy.js';
import type { MemberRole } from './services.js';

/** Why a change did not go through. `notAllowed` is for a plain 403 or a 404. */
export const membersProblem = (error: AppError, notAllowed: string): string =>
	platformsProblem(error, notAllowed);

const maybeNotAdmin =
	'You may not be an admin any more. If you became one lately, you may have to wait.';

export const ROLE_LABEL: Record<MemberRole, string> = {
	admin: 'Admin',
	match_manager: 'Match manager'
};

// Rename.

export const RENAME = 'Rename';
export const RENAME_TITLE = 'Rename this organizer';
export const RENAME_MEANS = 'The people who act for this organizer see the new name.';
export const RENAMED = 'Name changed';
export const NAME_TOO_LONG = `Keep the name to ${ORGANIZER_NAME_MAX} characters or fewer.`;
export const NAME_REFUSED = "This name can't be used. Check it and try again.";
export const nameLocked = (organizer: string) =>
	`OPEN verified ${organizer} under this name, so it can't be changed here. Only OPEN can change it.`;
export const renameNotAllowed = (organizer: string) =>
	`You can't rename ${organizer} right now. ${maybeNotAdmin}`;
export const RENAME_TWO_FACTOR_TITLE = 'Turn on two-factor sign-in to change the name.';

// The Members page.

export const MEMBERS_TITLE = 'Members';
export const MEMBERS_LOADING = 'Loading the members…';
export const MEMBERS_LOAD_FAILED =
	"We can't load these members right now. Check your connection and try again.";
export const membersNotShown = (organizer: string) =>
	`We can't show you the members of ${organizer}. If you joined lately, you may have to wait before you can see them.`;
export const managedByAdmin = (organizer: string) =>
	`An admin of ${organizer} manages its members.`;
export const MEMBERS_TWO_FACTOR_TITLE = 'Turn on two-factor sign-in to see members.';

/** What each role may do. Before OPEN verifies an organizer, only an admin can do anything for it. */
export const rolesMean = (organizer: string, verified: boolean): string[] => [
	...(verified
		? [
				`A match manager adds Events, records matches and settles disputes for ${organizer}.`,
				`An admin does all of that, and also manages the members, the platforms and the application to OPEN for ${organizer}.`
			]
		: [
				`An admin manages the members and the application to OPEN for ${organizer}.`,
				`Once OPEN verifies ${organizer}, admins and match managers can add Events, record matches and settle disputes, and admins can give platforms access.`
			]),
	'Both roles need two-factor sign-in.'
];
export const newMembersWait = (organizer: string) =>
	`A new member of ${organizer} waits for a while before they can record matches that count or manage anything. OPEN sets the time.`;
/** For someone who just joined an organizer that OPEN has not verified. */
export const startsOnceVerified = (organizer: string) =>
	`OPEN hasn't verified ${organizer} yet. Adding Events, recording matches and settling disputes start once it does.`;

export const YOU = 'You';
export const NO_NAME = 'No name to show';
export const NO_PLAYER = 'No player profile';
export const NO_PLAYER_WHY =
	"This member has no player profile yet, so you can't change their role or remove them here.";
export const NO_PLAYER_WHY_YOU =
	"You have no player profile yet, so you can't change your role or leave here.";

// The invite.

export const INVITE_TITLE = 'Invite someone';
export const INVITE_MEANS =
	'They get an email with a link. To accept, they sign in to OPEN with that address, or create an account with it.';
export const EMAIL = 'Email';
export const ROLE = 'Role';
export const SEND_INVITE = 'Send invite';
export const ENTER_EMAIL = 'Enter an email address.';
export const EMAIL_REFUSED = 'Enter a valid email address.';
/** The same two lines for every address. */
export const INVITED_TITLE = 'If this address can be invited, an email with a link is on its way.';
export const INVITED_TEXT =
	'The link works once and for 7 days. The person accepts while signed in to OPEN with that address.';
export const tooManyInvites = (organizer: string) =>
	`${organizer} has too many open invites. Wait until some are accepted or run out, then try again.`;
export const inviteNotAllowed = (organizer: string) =>
	`You can't invite anyone for ${organizer} right now. ${maybeNotAdmin}`;

// A role change and a removal.

export const MAKE: Record<MemberRole, string> = {
	admin: 'Make admin',
	match_manager: 'Make match manager'
};
export const REMOVE = 'Remove';
export const LEAVE = 'Leave';

const THEIR_INVITES = 'Invites they sent stop working.';
const YOUR_INVITES = 'Invites you sent stop working.';
const MATCHES_STAY = 'Matches already recorded stay.';

/** What a confirm asks, and what will change. */
export type ChangeText = { title: string; means: string[] };

/** What both roles do for an organizer, which the backend allows only once OPEN verified it. */
const EVENT_WORK = 'add Events, record matches and settle disputes';

export const makeAdminText = (
	member: string,
	organizer: string,
	verified: boolean
): ChangeText => ({
	title: `Make ${member} an admin?`,
	means: verified
		? [
				`${member} can then manage the members, the platforms and the application to OPEN for ${organizer}, as well as ${EVENT_WORK}.`
			]
		: [
				`${member} can then manage the members and the application to OPEN for ${organizer}.`,
				`Once OPEN verifies ${organizer}, they can also give platforms access, ${EVENT_WORK}.`
			]
});
export const makeManagerText = (
	member: string,
	organizer: string,
	verified: boolean
): ChangeText => ({
	title: `Make ${member} a match manager?`,
	means: [
		...(verified
			? [
					`${member} can still ${EVENT_WORK} for ${organizer}, but can't manage its members or platforms any more.`
				]
			: [
					`${member} can't manage the members of ${organizer} or its application to OPEN any more.`,
					`Once OPEN verifies ${organizer}, they can ${EVENT_WORK}.`
				]),
		THEIR_INVITES
	]
});
export const giveUpAdminText = (organizer: string, verified: boolean): ChangeText => ({
	title: 'Give up your admin role?',
	means: [
		...(verified
			? [
					`You can still ${EVENT_WORK} for ${organizer}, but can't manage its members or platforms any more.`
				]
			: [
					`You can't manage the members of ${organizer} or its application to OPEN any more.`,
					`Once OPEN verifies ${organizer}, you can ${EVENT_WORK}.`
				]),
		YOUR_INVITES,
		'Only another admin can undo this.'
	]
});
export const removeText = (member: string, organizer: string, admin: boolean): ChangeText => ({
	title: `Remove ${member} from ${organizer}?`,
	means: [
		`${member} can't do anything for ${organizer} any more.`,
		...(admin ? [THEIR_INVITES] : []),
		MATCHES_STAY,
		'They can only come back with a new invite.'
	]
});
export const leaveText = (organizer: string): ChangeText => ({
	title: `Leave ${organizer}?`,
	means: [
		`You can't do anything for ${organizer} any more.`,
		YOUR_INVITES,
		MATCHES_STAY,
		'Only another admin can undo this, with a new invite.'
	]
});

const a = (role: MemberRole) => (role === 'admin' ? 'an admin' : 'a match manager');
export const roleChanged = (member: string, organizer: string, role: MemberRole) =>
	`${member} is now ${a(role)} of ${organizer}.`;
export const yourRoleChanged = (organizer: string, role: MemberRole) =>
	`You are now ${a(role)} of ${organizer}.`;
export const memberGone = (member: string, organizer: string) =>
	`${member} is no longer a member of ${organizer}.`;
export const youLeft = (organizer: string) => `You left ${organizer}.`;

export const lastAdmin = (organizer: string) =>
	`${organizer} must keep an admin with two-factor sign-in. A new member who is still waiting doesn't count. Make another member with two-factor sign-in an admin first.`;
export const adminRefused = (member: string) =>
	`${member} can't be an admin yet. They need an active account with a verified email address.`;
export const changeNotAllowed = (member: string, organizer: string) =>
	`You can't change ${member}'s membership right now. You may not be an admin of ${organizer} any more. If you became one lately, you may have to wait.`;
export const yourChangeNotAllowed = (organizer: string) =>
	`You can't change your membership of ${organizer} right now. ${maybeNotAdmin}`;

// Accepting an invite.

export const ACCEPT_TITLE = 'Organizer invite';
export const ACCEPT_INVITE = 'Accept invite';
export const ACCEPT_MEANS =
	'If you accept, you can act for the organizer on OPEN, in the role the email names.';
export const ACCEPT_ADDRESS = 'The invite must have been sent to this address.';
/** Ends "Check your connection, then try again before", after a sign out with no clear answer. */
export const ACCEPT_AFTER_SIGN_OUT = 'you sign in with another account';
export const youWait = (organizer: string) =>
	`You wait for a while before you can record matches that count, and you can't do anything for ${organizer} until then. OPEN sets the time.`;
export const youNeedTwoFactor = (organizer: string) =>
	`You need two-factor sign-in to do anything for ${organizer}.`;
export const ALREADY_MEMBER = 'You are a member of this organizer already.';
export const GO_TO_EVENTS = 'Go to Events';
/** One text for every cause: the backend never says which applies. */
export const INVITE_REFUSED_TITLE = "This invite can't be accepted.";
export const INVITE_REFUSED: string[] = [
	'It works once, for 7 days, and only for the address it was sent to.',
	'Sign in with that address, and verify it if you have not. If that is done, ask the organizer for a new invite.'
];
export const NO_PLAYER_YET =
	'You also need to finish your player details first. Then open the invite again from its email.';
export const FINISH_DETAILS = 'Finish your player details';
