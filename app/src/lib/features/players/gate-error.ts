import { failureAdvice, loadFailedText, type AppErrorKind } from '#lib/api/index.js';

/**
 * What the player's own code gate says when the code could not be read. `what` names what the page
 * would show, such as "your profile". Only a lost connection says that the server can't be reached.
 */
export function gateErrorText(kind: AppErrorKind | null, what?: string): string {
	if (kind !== 'network') return what ? loadFailedText(kind, what) : failureAdvice(kind);
	const problem = "We can't reach the server";
	return `${problem}${what ? `, so we can't load ${what}` : ''}. ${failureAdvice(kind)}`;
}
