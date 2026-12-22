/**
 * The state of the results upload form. Every error is keyed like the backend's 422 fields
 * (`file`, `game_target`, `location`), so a client check and a server
 * answer land on the same field. The client checks are a convenience: the backend checks again.
 *
 * The file's text is read only to count its match rows. It is never kept here or shown.
 */
import { MFA_REQUIRED, failureAdvice, isAppError, type ApiOption } from '#lib/api/index.js';
import {
	RESULTS_FILE_MAX_BYTES,
	RESULTS_FILE_MAX_ROWS,
	countMatchRows,
	type GameTarget,
	type ResultsFile
} from '#lib/domain/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import {
	CHOOSE_FILE,
	FILE_TOO_LARGE,
	FILE_UNREADABLE,
	NETWORK_PROBLEM,
	TOO_MANY_ROWS,
	UPLOAD_ACCEPTED_UNREADABLE,
	UPLOAD_FIELDS,
	UPLOAD_GONE,
	UPLOAD_NEEDS_TWO_FACTOR,
	type UploadField
} from './copy.js';
import { CHANGES_CLOSED } from './event-match-copy.js';
import { AccountChanged, UploadAccepted, createResultsFile } from './services.js';

export type UploadFormError = { message: string; twoFactorLink: boolean };

export type UploadOutcome =
	| { kind: 'uploaded'; file: ResultsFile }
	/** The backend took the file, but its answer could not be read: go to the report by code. */
	| { kind: 'accepted'; code: string }
	/** A client check failed: nothing was sent. */
	| { kind: 'invalid' }
	/** A send is already on its way: nothing more was sent. */
	| { kind: 'busy' }
	/** The two-factor prompt was cancelled: the form is as it was. */
	| { kind: 'cancelled' }
	/** The account changed before the answer came: nothing changed. */
	| { kind: 'dropped' }
	| { kind: 'failed' };

const isField = (name: string): name is UploadField =>
	(UPLOAD_FIELDS as readonly string[]).includes(name);

/** A 422 field without the `form.` or `file.` location ninja puts in front. */
const fieldName = (path: string): string => path.replace(/^(form|file)\./, '');

export class UploadForm {
	readonly event: string;
	file = $state<File | null>(null);
	gameTarget = $state<GameTarget>(11);
	location = $state('');
	errors = $state<Partial<Record<UploadField, string>>>({});
	formError = $state<UploadFormError | null>(null);
	submitting = $state(false);
	/** The backend took the file, but its answer could not be read: nothing more to send. */
	received = $state(false);
	/** The Event ended more than 30 days ago: the backend takes no more files for it. */
	windowClosed = $state(false);

	constructor(event: string) {
		this.event = event;
	}

	/** The id of a field's input, for labels and focus. */
	static fieldId(field: UploadField): string {
		return `upload-${field}`;
	}

	/** The client checks. Reads the file only to count its rows. */
	private async check(): Promise<Partial<Record<UploadField, string>>> {
		const errors: Partial<Record<UploadField, string>> = {};
		const file = this.file;
		if (!file) errors.file = CHOOSE_FILE;
		else if (file.size > RESULTS_FILE_MAX_BYTES) errors.file = FILE_TOO_LARGE;
		else {
			const rows = await file.text().then(countMatchRows, () => null);
			// The browser can't read a file that changed or moved after it was chosen.
			if (rows === null) errors.file = FILE_UNREADABLE;
			else if (rows > RESULTS_FILE_MAX_ROWS) errors.file = TOO_MANY_ROWS;
		}
		return errors;
	}

	/** Moves focus to the first field with an error, once the page has updated. */
	focusFirstError(): void {
		const field = UPLOAD_FIELDS.find((name) => this.errors[name]);
		if (typeof document === 'undefined') return;
		const target = field ? UploadForm.fieldId(field) : this.formError ? 'upload-problem' : null;
		if (!target) return;
		queueMicrotask(() => {
			const element = document.getElementById(target);
			// A radio group takes focus on its chosen radio, as the arrow keys expect.
			const radio =
				element?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]') ??
				element?.querySelector<HTMLElement>('[role="radio"]');
			(radio ?? element)?.focus();
		});
	}

	/** The copy for a refusal: field messages, and a form message. */
	private refused(error: unknown): void {
		const form = (message: string, twoFactorLink = false) => {
			this.formError = { message, twoFactorLink };
		};
		if (!isAppError(error)) return form(failureAdvice(null));
		if (error.kind === 'network') return form(NETWORK_PROBLEM);
		if (error.status === 413) {
			this.errors = { file: FILE_TOO_LARGE };
			return;
		}
		if (error.status === 404) return form(UPLOAD_GONE);
		if (error.status === 403 && error.code === MFA_REQUIRED) {
			return form(UPLOAD_NEEDS_TWO_FACTOR, session.mfaEnrolled !== true);
		}
		if (error.status === 409 && error.code === 'change_window_closed') {
			this.windowClosed = true;
			return form(CHANGES_CLOSED);
		}
		if (error.status === 422) {
			const errors: Partial<Record<UploadField, string>> = {};
			const others: string[] = [];
			for (const [path, messages] of Object.entries(error.fields)) {
				const name = fieldName(path);
				if (!messages[0]) continue;
				if (isField(name)) errors[name] ??= messages[0];
				else others.push(messages[0]);
			}
			this.errors = errors;
			const none = Object.keys(errors).length === 0;
			if (others[0] ?? none) form(others[0] ?? error.message);
			return;
		}
		form(error.message);
	}

	async submit(options: ApiOption = {}): Promise<UploadOutcome> {
		if (this.submitting || this.received || this.windowClosed) return { kind: 'busy' };
		this.submitting = true;
		this.errors = {};
		this.formError = null;
		try {
			const errors = await this.check();
			if (Object.keys(errors).length > 0) {
				this.errors = errors;
				this.focusFirstError();
				return { kind: 'invalid' };
			}
			const file = await createResultsFile(
				this.event,
				{
					file: this.file as File,
					gameTarget: this.gameTarget,
					location: this.location.trim()
				},
				options
			);
			return { kind: 'uploaded', file };
		} catch (error) {
			if (error instanceof ReauthCancelled) return { kind: 'cancelled' };
			if (error instanceof AccountChanged) return { kind: 'dropped' };
			// Taken, so never an invitation to send it again.
			if (error instanceof UploadAccepted) {
				if (error.code) return { kind: 'accepted', code: error.code };
				this.received = true;
				this.formError = { message: UPLOAD_ACCEPTED_UNREADABLE, twoFactorLink: false };
				this.focusFirstError();
				return { kind: 'failed' };
			}
			this.refused(error);
			this.focusFirstError();
			return { kind: 'failed' };
		} finally {
			this.submitting = false;
		}
	}
}
