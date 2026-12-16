/**
 * Helpers for the organizer upload page tests (`upload-pages.svelte.test.ts`): a made-up
 * membership and the account set-up both blocks share. No real player data.
 */
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';

/** A made-up membership of the Larkspur Paddle League in the given role, verified, not in a trial. */
export function membershipAs(role: OrganizerMembership['role']): OrganizerMembership {
	return {
		organizer: 'G-K7MQ-2RD4',
		name: 'Larkspur Paddle League',
		role,
		verified: true,
		verification_requested: false,
		in_trial: false,
		trial: null
	};
}

/** A fetch that never answers, for the reads a test is not about. */
export const NEVER_ANSWERS: typeof fetch = () => new Promise<Response>(() => undefined);

/** Signs in an account as the layout does, with its memberships, or none known yet (null). */
export function signInAs(email: string, organizers: OrganizerMembership[] | null): void {
	session.apply({ status: 'signed_in', email });
	if (organizers) session.organizers = organizers;
	session.mfaEnrolled = true;
}
