import { MATCH_MAX_AGE_DAYS } from '#lib/domain/index.js';
import type { QueuedMatch } from './types.js';
import type { WaitReason } from './queue.svelte.js';

/** "1 match waiting to send", "2 matches waiting to send". */
export function waitingTitle(count: number): string {
	return count === 1 ? '1 match waiting to send' : `${count} matches waiting to send`;
}

/** What happens next to the waiting matches. */
export function waitingText(
	count: number,
	reason: WaitReason,
	online: boolean,
	sending = false
): string {
	const it = count === 1 ? 'it' : 'them';
	// Whatever stopped the last try, a send is under way now.
	if (sending) return `We're sending ${it} now.`;
	if (reason === 'signin') return `Your session ended. Sign in again to send ${it}.`;
	if (reason === 'mfa') {
		return `Sending ${it} needs two-factor authentication. Set it up or confirm with a code, then send ${it}.`;
	}
	if (reason === 'agreements') {
		return `To send ${it}, accept the updated terms at the top of the page first.`;
	}
	if (!online || reason === 'offline') {
		return `${count === 1 ? "It's" : "They're"} saved on this device. We'll send ${it} when you're back online.`;
	}
	if (reason === 'retry')
		return `We couldn't send ${it} yet. We'll keep trying while the app is open.`;
	return `We're sending ${it} now.`;
}

/** The title on a match the backend refused. */
export function refusedTitle(problem: QueuedMatch['problem']): string {
	return problem?.kind === 'duplicate'
		? 'This match is already recorded'
		: "This match wasn't recorded";
}

/** What a match that needs an answer asks. The notice shows the whole question. */
export const AGAIN_MESSAGE = 'Did you play these teams again?';

/** The title on a match whose earlier matches no longer stand. */
export const GONE_TITLE = "This match wasn't sent";

/** What the player can do about a match whose earlier matches were voided. */
export function goneText(count: number): string {
	const had =
		count === 1
			? 'OPEN had a match between these teams on this day, but it was voided.'
			: 'OPEN had matches between these teams on this day, but they were voided.';
	return `${had} Record this match if you played it, or delete it.`;
}

/** Shown on a match that needs an answer when the answer could not be stored. */
export const answerNotSavedText =
	"Couldn't save your answer on this device. Reload the page, then try again.";

/** Shown on a refused match when deleting it from the device failed. */
export const deleteFailedText =
	"Couldn't delete this match from this device. Reload the page, then try again.";

/** Shown when the old copy of a fixed match could not be deleted from the device. */
export const oldCopyNotDeletedText =
	"Couldn't delete the old copy of this match. It is still saved on this device.";

/** The warning before a sign out deletes unsent matches, or null when there are none. */
export function signOutWarning(unsent: number): string | null {
	if (unsent === 0) return null;
	if (unsent === 1) {
		return "1 match hasn't been sent yet. It's only on this device, and signing out deletes it.";
	}
	return `${unsent} matches haven't been sent yet. They're only on this device, and signing out deletes them.`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Played 14 Nov 2026 · 11-6, 11-8", with the player's team's points first. */
export function matchSummary(item: QueuedMatch): string {
	const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(item.body.played_on ?? '');
	const month = found ? MONTHS[Number(found[2]) - 1] : undefined;
	const date = found && month ? `${Number(found[3])} ${month} ${found[1]}` : item.body.played_on;
	const ownFirst = !item.body.team_b?.includes(item.own);
	const games = (item.body.games ?? [])
		.map((g) => (ownFirst ? `${g.team_a}-${g.team_b}` : `${g.team_b}-${g.team_a}`))
		.join(', ');
	return games ? `Played ${date} · ${games}` : `Played ${date}`;
}

/** What a match that reached the backend too late says, in place of the backend's text. */
const TOO_LATE = [
	`It wasn't sent in time. A match must be sent within ${MATCH_MAX_AGE_DAYS} days of the day it was played.`,
	'If the date is wrong, fix it and record the match again.'
];

/** Why a match was refused, one line for each problem, without repeats. */
export function problemLines(item: QueuedMatch): string[] {
	if (!item.problem) return [];
	const { message, fields, tooOld } = item.problem;
	const lines = tooOld ? [...TOO_LATE] : [message];
	for (const [field, messages] of Object.entries(fields)) {
		if (tooOld && field === 'played_on') continue;
		for (const message of messages) if (!lines.includes(message)) lines.push(message);
	}
	return lines;
}

/** What to tell a player whose queued matches were deleted for age. Null when none were. */
export function expiredText(count: number, days: number): string | null {
	if (count <= 0) return null;
	const what =
		count === 1
			? 'A match you recorded offline was deleted from this device'
			: `${count} matches you recorded offline were deleted from this device`;
	return `${what} because ${count === 1 ? 'it' : 'they'} still hadn't been sent after ${days} days.`;
}
