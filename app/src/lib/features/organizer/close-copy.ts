/**
 * The text about closing an organizer (frontend#994, backend ADR 0054 as amended): the button on
 * "Your organizers" and after a withdrawal, its dialog, and why it didn't go through. `name` is the
 * organizer's name.
 *
 * Nobody can undo a close, so the dialog says that first. Only the backend's 204 may be called
 * "closed". The button that dismisses the dialog is never called "Close".
 */
import { failureAdvice, type AppError, type AppErrorKind } from '#lib/api/index.js';
import { platformsProblem } from './platforms-copy.js';

export const CLOSE_ORGANIZER = 'Close organizer';
export const closeLabel = (name: string) => `${CLOSE_ORGANIZER}, ${name}`;

/** After a withdrawal, above the application form. */
export const closeOffer = (name: string) =>
	`Don't need ${name} any more? You can close it for good.`;

export const closeTitle = (name: string) => `Close ${name}?`;
/** What a close does, one paragraph each. It follows what the backend deletes, blanks and keeps. */
export const CLOSE_MEANS = [
	'This is permanent. Nobody can open it again, not even OPEN.',
	'It leaves Your organizers for every member, and nobody can act for it any more. Open invites stop working. Clubs that allowed it and platforms with access are removed from it. Any other admins get an email.',
	'OPEN changes its name to "Removed organizer", and erases the text and links in its past verification requests. OPEN keeps its OPEN Code, the closed requests without that text, and a record of who acted for it and who closed it.',
	'You can create a new organizer later.'
] as const;

export const closedText = (name: string) => `${name} is closed.`;
/** It is not in the account's list any more, and the app can't tell why. */
export const goneText = (name: string) =>
	`${name} isn't one of your organizers any more. It was closed, or you were removed from it.`;

export const CLOSE_TWO_FACTOR_TITLE = 'Turn on two-factor sign-in to close an organizer.';

/** Why it can't be closed as it is now. Another press can't help. By the code of the backend's 409. */
const REFUSED: Readonly<Record<string, (name: string) => string>> = {
	already_verified: (name) => `OPEN has verified ${name}, so it can't be closed.`,
	request_open: (name) =>
		`${name} has an open verification request. Withdraw the request first, then close the organizer.`,
	organizer_has_events: (name) => `${name} has at least one Event, so it can't be closed.`,
	organizer_owns_application: (name) =>
		`${name} owns a platform, so it can't be closed. Only OPEN can move the platform to another owner.`
};
/** Is this one of the refusals that another press can't change? */
export const isCloseRefused = (error: AppError): boolean => Object.hasOwn(REFUSED, error.code);

/** Before the address to write to, when the organizer owns a platform. */
export const WRITE_TO = 'Write to';

export const OK = 'OK';

/** After a sent close with no clear answer. The backend may have closed it, or may still do it. */
export const closeUnclear = (kind: AppErrorKind) =>
	`We can't tell if that worked. ${failureAdvice(kind)}`;

const closeNotAllowed = (name: string) =>
	`You can't close ${name} right now. You may not be an admin any more.`;

/** Why a close did not go through. */
export function closeProblem(error: AppError, name: string): string {
	if (isCloseRefused(error)) return REFUSED[error.code](name);
	return platformsProblem(error, closeNotAllowed(name));
}
