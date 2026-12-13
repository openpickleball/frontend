/** What the add and the correction pages give the record form alike. */
import { todayLocal, type OrganizerEvent } from '#lib/domain/index.js';
import { ReauthCancelled } from '#lib/features/auth/index.js';
import { formatDate } from '#lib/features/matches/index.js';
import type { ChangeRefusal, OrganizerForm } from '#lib/features/record-match/index.js';
import { dateOutside } from './event-match-copy.js';
import { changeProblem, type ChangeProblem } from './event-match-problem.js';
import { AccountChanged } from './services.js';

export function formDates(event: OrganizerEvent): OrganizerForm['dates'] {
	return {
		min: event.startDate,
		max: event.endDate,
		message: dateOutside(formatDate(event.startDate), formatDate(event.endDate))
	};
}

/** The date a new match starts on: today, or the Event's nearest day. */
export function startingDate(event: OrganizerEvent): string {
	const today = todayLocal();
	if (today < event.startDate) return event.startDate;
	return today > event.endDate ? event.endDate : today;
}

/**
 * Words a failed change for the form. Nothing after Cancel on the two-factor step, or for an
 * account that has left. `onover` runs when sending again would fail the same way.
 */
export function explainRefusal(
	cause: unknown,
	action: 'add' | 'change',
	onover: (problem: ChangeProblem) => void = () => {}
): ChangeRefusal | null {
	if (cause instanceof ReauthCancelled || cause instanceof AccountChanged) return null;
	const problem = changeProblem(cause, action);
	const final = problem.kind !== 'retry';
	if (final) onover(problem);
	return { message: problem.text, final, twoFactorLink: problem.twoFactorLink };
}
