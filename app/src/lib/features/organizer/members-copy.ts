/**
 * The titles, explanations, confirms and refusals about an organizer's name, members and invites
 * (frontend#517): Rename on "Your organizers", `/organizer/members/[code]` and
 * `/organizer/invites/[key]`. Text shared with Platforms is in `platforms-copy.ts`, and a few short
 * labels, such as Cancel and Save, are in the components. `organizer` is the organizer's name and
 * `member` what a member is called: their name, or their OPEN Code.
 *
 * Three things the copy must not do. It never says or hints whether an invited address has an
 * account, is a member or was invited before. The one exception is the backend's own answer at the
 * open invites limit: an address with an open invite still gets the 202 there. It never says who is
 * waiting as a new member, or for how long, because no answer of the backend does. And it never says
 * that members can settle disputes, or add, correct or void a match one by one, before the trial
 * that starts when OPEN verifies the organizer has ended.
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
export const MEMBERS_TWO_FACTOR_TEXT =
	'Organizer members need two-factor sign-in, because they act for everyone in their events.';

/** How far an organizer is with OPEN, which decides what its members can do for it. */
export type OrganizerStage = 'unverified' | 'trial' | 'open';
export const organizerStage = (membership: {
	verified: boolean;
	in_trial: boolean;
}): OrganizerStage => {
	if (!membership.verified) return 'unverified';
	return membership.in_trial ? 'trial' : 'open';
};

// Verification starts a trial. Until it ends the backend refuses the organizer a dispute's outcome
// and each change of a single match, but not an Event or a results file. It keeps refusing both for
// a match recorded during the trial.
const HELD_IN_TRIAL = "can't settle disputes for it, or add, correct or void a match one by one";
const ONCE_IT_ENDS = 'Once it ends, they can, for matches recorded after it.';
const waitsForTrialEnd = (organizer: string) =>
	`${organizer} is in its trial. Until it ends, members ${HELD_IN_TRIAL}. ${ONCE_IT_ENDS}`;
const AFTER_TRIAL =
	'Every new organizer starts with a trial. Settling disputes, and adding, correcting or voiding a match one by one, start after it, for matches recorded after it.';
/** A new member's wait doesn't decide this, so no text in the trial may read as if it did. */
const COUNTS_IN_TRIAL =
	'During the trial, a match counts once a player on each team confirms it, or an OPEN moderator releases it.';

/** What each role may do. Before OPEN verifies an organizer, only an admin can do anything for it. */
export const rolesMean = (organizer: string, stage: OrganizerStage): string[] => {
	const roles = {
		unverified: [
			`An admin manages the members and the application to OPEN for ${organizer}.`,
			`Once OPEN verifies ${organizer}, admins and match managers can add Events and upload results files, and admins can give platforms access.`,
			AFTER_TRIAL
		],
		trial: [
			`A match manager adds Events and uploads results files for ${organizer}.`,
			adminDoesAll(organizer),
			waitsForTrialEnd(organizer)
		],
		open: [
			`A match manager adds Events, records matches and settles disputes for ${organizer}.`,
			adminDoesAll(organizer)
		]
	}[stage];
	return [...roles, 'Both roles need two-factor sign-in.'];
};
const adminDoesAll = (organizer: string) =>
	`An admin does all of that, and also manages the members, the platforms and the application to OPEN for ${organizer}.`;
/** For a verified organizer: before that, nobody waits. */
export const newMembersWait = (organizer: string, inTrial: boolean) =>
	inTrial
		? `A new member of ${organizer} waits for a while before they can do anything for it. OPEN sets the time. ${COUNTS_IN_TRIAL}`
		: `A new member of ${organizer} waits for a while before they can record matches that count or manage anything. OPEN sets the time.`;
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

/** What both roles do for an organizer. The backend allows it once OPEN verified the organizer. */
const EVENT_WORK = {
	unverified: 'add Events and upload results files',
	trial: 'add Events and upload results files',
	open: 'add Events, record matches and settle disputes'
} satisfies Record<OrganizerStage, string>;

export const makeAdminText = (
	member: string,
	organizer: string,
	stage: OrganizerStage
): ChangeText => ({
	title: `Make ${member} an admin?`,
	means:
		stage === 'unverified'
			? [
					`${member} can then manage the members and the application to OPEN for ${organizer}.`,
					`Once OPEN verifies ${organizer}, they can also give platforms access, ${EVENT_WORK[stage]}.`,
					AFTER_TRIAL
				]
			: [
					`${member} can then manage the members, the platforms and the application to OPEN for ${organizer}, as well as ${EVENT_WORK[stage]}.`,
					...(stage === 'trial' ? [waitsForTrialEnd(organizer)] : [])
				]
});

/** What someone who stops being an admin can still do, and can't any more. */
const noLongerAdmin = (
	who: string,
	they: 'they' | 'you',
	organizer: string,
	stage: OrganizerStage
): string[] =>
	stage === 'unverified'
		? [
				`${who} can't manage the members of ${organizer} or its application to OPEN any more.`,
				`Once OPEN verifies ${organizer}, ${they} can ${EVENT_WORK[stage]}.`,
				AFTER_TRIAL
			]
		: [
				`${who} can still ${EVENT_WORK[stage]} for ${organizer}, but can't manage its members or platforms any more.`,
				...(stage === 'trial' ? [waitsForTrialEnd(organizer)] : [])
			];
export const makeManagerText = (
	member: string,
	organizer: string,
	stage: OrganizerStage
): ChangeText => ({
	title: `Make ${member} a match manager?`,
	means: [...noLongerAdmin(member, 'they', organizer, stage), THEIR_INVITES]
});
export const giveUpAdminText = (organizer: string, stage: OrganizerStage): ChangeText => ({
	title: 'Give up your admin role?',
	means: [
		...noLongerAdmin('You', 'you', organizer, stage),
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
/** True for every organizer: which one it is, the page learns only from the accept. */
export const ACCEPT_MEANS =
	'If you accept, you join the organizer on OPEN, in the role the email names. You may have to wait before you can do anything for it.';
export const ACCEPT_ADDRESS = 'The invite must have been sent to this address.';
/** Ends "Check your connection, then try again before", after a sign out with no clear answer. */
export const ACCEPT_AFTER_SIGN_OUT = 'you sign in with another account';
/** For someone who just joined: what they can't do for the organizer yet. */
export const notYet = (organizer: string, stage: OrganizerStage): string[] => {
	if (stage === 'unverified') {
		return [
			`OPEN hasn't verified ${organizer} yet. Adding Events and uploading results files start once it does.`,
			AFTER_TRIAL
		];
	}
	if (stage === 'open') {
		return [
			`You wait for a while before you can record matches that count, and you can't do anything for ${organizer} until then. OPEN sets the time.`
		];
	}
	return [
		`You wait for a while before you can do anything for ${organizer}. OPEN sets the time.`,
		`${organizer} is in its trial. Until it ends, members can ${EVENT_WORK.trial}, but ${HELD_IN_TRIAL}. ${ONCE_IT_ENDS}`,
		COUNTS_IN_TRIAL
	];
};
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
