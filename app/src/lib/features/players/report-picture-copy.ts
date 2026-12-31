import {
	AGREEMENTS_REQUIRED,
	MFA_REQUIRED,
	REAUTHENTICATION_REQUIRED,
	isAppError,
	waitText
} from '#lib/api/index.js';
import type { PictureReportReason } from './types.js';

/** Each reason in plain words. Typed so every reason the schema has gets a label. */
export const REPORT_REASON_LABELS: Record<PictureReportReason, string> = {
	sexual_content: 'Sexual content',
	violence_or_hate: 'Violence or hate',
	not_this_player: "This isn't the player",
	other: 'Something else'
};

/** The order the dialog lists the reasons in. */
export const REPORT_REASON_ORDER: readonly PictureReportReason[] = [
	'sexual_content',
	'violence_or_hate',
	'not_this_player',
	'other'
];

export const REPORT_OPEN_BUTTON = 'Report picture';
export const REPORT_DIALOG_TITLE = 'Report this picture';
export const REPORT_REASON_LEGEND = 'Reason';
export const REPORT_REASON_MISSING = 'Choose a reason.';
export const REPORT_SEND_BUTTON = 'Send report';
export const REPORT_SENDING = 'Sending…';
export const REPORT_SENT_TOAST = 'Thanks. OPEN Moderators will review this picture.';

/** Who sees the report. "They" is the player: it never names who reported. */
export function reportPictureNote(name: string): string {
	return `Your report goes to OPEN Moderators, not to ${name}. They won't know who reported it.`;
}

/** What the dialog's alert says when a report did not go through, and whether to offer Sign in. */
export type ReportPictureProblem = { text: string; signIn: boolean };

const ALREADY_REPORTED = 'You already reported this picture. OPEN Moderators will review it.';
const FALLBACK = "We couldn't send the report. Try again.";
const REPORT_FORBIDDEN = "You can't report pictures right now.";

/** `alreadyReported` is what a 409 says: a report of the same picture is open. */
export function reportPictureProblem(
	cause: unknown,
	alreadyReported = ALREADY_REPORTED
): ReportPictureProblem {
	const plain = (text: string): ReportPictureProblem => ({ text, signIn: false });
	if (!isAppError(cause)) return plain(FALLBACK);
	switch (cause.kind) {
		case 'conflict':
			return plain(alreadyReported);
		case 'not_found':
			return plain("This picture isn't shown anymore.");
		case 'throttled':
			return plain(`Too many reports today. Try again ${waitText(cause.retryAfter ?? null)}.`);
		case 'unauthenticated':
			return { text: 'Your session ended. Sign in again to send the report.', signIn: true };
		case 'network':
			return plain(cause.message || FALLBACK);
	}
	// The account needs two-factor or a recent sign-in, or is held until the player accepts the
	// updated terms.
	if (
		cause.code === MFA_REQUIRED ||
		cause.code === AGREEMENTS_REQUIRED ||
		cause.code === REAUTHENTICATION_REQUIRED
	) {
		return plain(cause.message);
	}
	// Pictures are off for this account: trying again won't help.
	if (cause.kind === 'forbidden') return plain(REPORT_FORBIDDEN);
	return plain(FALLBACK);
}
