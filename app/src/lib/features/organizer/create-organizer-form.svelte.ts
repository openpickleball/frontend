/**
 * The state of the "Become an organizer" form (`/organizer/new`). One field, the name. The client
 * check is a convenience: the backend checks the name again, and decides who may create an
 * organizer (a verified email, and a limit per account).
 */
import { AGREEMENTS_REQUIRED, isAppError, type ApiOption } from '#lib/api/index.js';
import { waitText } from '#lib/features/record-match/index.js';
import {
	CREATE_EMAIL_UNVERIFIED,
	CREATE_FAILED,
	CREATE_LIMIT,
	ENTER_ORGANIZER_NAME,
	tooManyRequests
} from './copy.js';
import { AccountChanged, createOrganizer, type OrganizerMembershipOut } from './services.js';

export type CreateOrganizerOutcome =
	| { kind: 'created'; organizer: OrganizerMembershipOut }
	/** The client check failed, or a send is on its way: nothing was sent. */
	| { kind: 'invalid' }
	| { kind: 'busy' }
	/** Another account signed in before the answer came: nothing changed. */
	| { kind: 'dropped' }
	| { kind: 'failed' };

/** What a refused create says: a message on the name field, or one for the whole form. */
export function createErrorCopy(error: unknown): { field: string; form: string } {
	if (!isAppError(error)) return { field: '', form: CREATE_FAILED };
	// Held until the player accepts the updated terms (backend ADR 0082): not about the email.
	if (error.code === AGREEMENTS_REQUIRED) return { field: '', form: error.message };
	switch (error.status) {
		case 403:
			return { field: '', form: CREATE_EMAIL_UNVERIFIED };
		case 409:
			return { field: '', form: CREATE_LIMIT };
		case 422: {
			const name = error.fields.name?.[0];
			if (name) return { field: name, form: '' };
			const other = Object.values(error.fields).find((messages) => messages[0])?.[0];
			return { field: '', form: other ?? error.message };
		}
		case 429:
			return { field: '', form: tooManyRequests(waitText(error.retryAfter ?? null)) };
	}
	return { field: '', form: error.message };
}

export class CreateOrganizerForm {
	name = $state('');
	/** The message on the name field. Empty when it is fine. */
	nameError = $state('');
	/** The message for the whole form. Empty when there is none. */
	formError = $state('');
	submitting = $state(false);

	async submit(options: ApiOption = {}): Promise<CreateOrganizerOutcome> {
		if (this.submitting) return { kind: 'busy' };
		const name = this.name.trim();
		this.formError = '';
		this.nameError = name ? '' : ENTER_ORGANIZER_NAME;
		if (this.nameError) return { kind: 'invalid' };
		this.submitting = true;
		try {
			return { kind: 'created', organizer: await createOrganizer(name, options) };
		} catch (error) {
			if (error instanceof AccountChanged) return { kind: 'dropped' };
			const copy = createErrorCopy(error);
			this.nameError = copy.field;
			this.formError = copy.form;
			return { kind: 'failed' };
		} finally {
			this.submitting = false;
		}
	}
}
