import { AGREEMENTS_REQUIRED, MFA_REQUIRED, isAppError, waitText } from '#lib/api/index.js';
import type { OrganizerReportReason } from './services.js';

/** Each reason in plain words. Typed so every reason the schema has gets a label. */
export const REASON_LABELS: Record<OrganizerReportReason, string> = {
	wrong_results: 'It records wrong results',
	fake_matches: "It records matches that didn't happen",
	ignores_disputes: 'It ignores disputes',
	misuses_player_data: 'It misuses player data',
	other: 'Something else'
};

/** The order the dialog lists the reasons in. */
export const REASON_ORDER: readonly OrganizerReportReason[] = [
	'wrong_results',
	'fake_matches',
	'ignores_disputes',
	'misuses_player_data',
	'other'
];

export const SECTION_TITLE = 'Event organizer';
export const SECTION_TEXT =
	"If this event's organizer records results or handles disputes unfairly, you can report it to OPEN Moderators.";
export const OPEN_BUTTON = 'Report this organizer';
export const DIALOG_TITLE = "Report this event's organizer";
export const REASON_LEGEND = 'Reason';
export const REASON_MISSING = 'Choose a reason.';
export const SEND_BUTTON = 'Send report';
export const SENDING = 'Sending…';
export const SENT_TOAST = 'Report sent to OPEN Moderators.';

/** Said before the send button: what a report does and does not do. */
export const REPORT_NOTE =
	"The organizer never learns who reported it. A report doesn't change any match or rating by itself. OPEN Moderators review it and decide whether the organizer stays verified.";

/** Where things stand once the backend gave a final answer: 201, 409 and 404. */
export type ReportState = 'sent' | 'exists' | 'unavailable';

/** What `ReportSection` says for one kind of report. */
export type ReportTexts<Reason extends string> = {
	title: string;
	/** One sentence over the button. */
	text: string;
	button: string;
	dialogTitle: string;
	/** In the order the dialog lists them. */
	reasons: readonly { value: Reason; label: string }[];
	/** Said before the send button: what a report does and does not do. */
	note: string;
	states: Record<ReportState, string>;
};

export const STATE_TEXT: Record<ReportState, string> = {
	sent: "You reported this event's organizer. OPEN Moderators will review it.",
	exists: 'You already have an open report on this organizer. OPEN Moderators will review it.',
	unavailable: "This organizer can't be reported now. It may no longer be verified."
};

/** What the dialog's alert says when a report did not go through, and whether to offer Sign in. */
export type ReportProblem = { text: string; signIn: boolean };

export function reportProblem(cause: unknown): ReportProblem {
	const plain = (text: string): ReportProblem => ({ text, signIn: false });
	if (!isAppError(cause)) return plain("We couldn't send the report. Try again.");
	if (cause.kind === 'throttled') {
		return plain(
			`You've sent too many reports today. Try again ${waitText(cause.retryAfter ?? null)}.`
		);
	}
	if (cause.kind === 'unauthenticated') {
		return { text: 'Your session ended. Sign in again to send the report.', signIn: true };
	}
	// The account needs two-factor, or this session has not passed it: say that, as `actionProblem` does.
	if (cause.code === MFA_REQUIRED) return plain(cause.message);
	// The account is held until the player accepts the updated terms (backend ADR 0082).
	if (cause.code === AGREEMENTS_REQUIRED) return plain(cause.message);
	if (cause.kind === 'network') return plain('This needs a connection. Check it, then try again.');
	return plain("We couldn't send the report. Try again.");
}
