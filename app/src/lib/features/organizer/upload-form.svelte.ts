/**
 * The state of the results upload form and of the review it opens. Every error is keyed like the
 * backend's 422 fields (`UPLOAD_FIELDS`), so a client check and a server answer land
 * on the same field. The client checks are a convenience: the backend checks again.
 *
 * An upload is two presses. `check()` reads the file's bytes once and asks the backend what they
 * would do, which records nothing. `record()` then sends those same bytes with the same options,
 * whatever happened to the file or the form since. The bytes and the rows read from them stay in
 * memory only, until the review ends or the page goes.
 */
import { MFA_REQUIRED, failureAdvice, isAppError, type ApiOption } from '#lib/api/index.js';
import {
	RESULTS_FILE_MAX_BYTES,
	RESULTS_FILE_MAX_ROWS,
	countMatchRows,
	scoreCapProblem,
	type GameTarget,
	type ResultsFile,
	type ResultsPreview,
	type WinBy
} from '#lib/domain/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import { capOf } from '#lib/features/record-match/index.js';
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
	fileErrorCopy,
	type UploadField
} from './copy.js';
import { CHANGES_CLOSED } from './event-match-copy.js';
import { CHANGED_WHILE_CHECKING, MAYBE_RECORDED, MAYBE_RECORDED_CLOSED } from './review-copy.js';
import { reviewRows, type ReviewRows } from './review-rows.js';
import {
	AccountChanged,
	UploadAccepted,
	createResultsFile,
	previewResultsFile,
	type ResultsUpload
} from './services.js';

export type UploadFormError = {
	message: string;
	twoFactorLink: boolean;
	/** What else the reader has to know, beside the message. */
	advice?: string;
};
type FieldErrors = Partial<Record<UploadField, string>>;

/** What the backend said of a file, with the very file and options it was about. */
export type Review = Readonly<{ sent: ResultsUpload; preview: ResultsPreview; rows: ReviewRows }>;

/** What a check is about: the chosen file and options. */
type Chosen = Readonly<{
	file: File | null;
	gameTarget: GameTarget;
	winBy: WinBy;
	/** As typed, without the spaces around it. */
	scoreCap: string;
	location: string;
}>;

const sameChoice = (a: Chosen | null, b: Chosen): boolean =>
	a !== null &&
	a.file === b.file &&
	a.gameTarget === b.gameTarget &&
	a.winBy === b.winBy &&
	a.scoreCap === b.scoreCap &&
	a.location === b.location;

/** What both presses can end with when nothing was opened or sent. */
type NoOutcome =
	/** A press is already on its way, or there is nothing to send: nothing more was sent. */
	| { kind: 'busy' }
	/** The two-factor prompt was cancelled: all is as it was. */
	| { kind: 'cancelled' }
	/** The account changed or the page went before the answer came: nothing changed. */
	| { kind: 'dropped' }
	| { kind: 'failed' };

export type CheckOutcome =
	| { kind: 'review' }
	/** A client check failed: nothing was sent. */
	| { kind: 'invalid' }
	/** The file or an option is not what was checked any more: the answer was dropped. */
	| { kind: 'changed' }
	| NoOutcome;

export type RecordOutcome =
	| { kind: 'uploaded'; file: ResultsFile }
	/** The backend took the file, but its answer could not be read: go to the report by code. */
	| { kind: 'accepted'; code: string }
	| NoOutcome;

const isField = (name: string): name is UploadField =>
	(UPLOAD_FIELDS as readonly string[]).includes(name);

/** A 422 field without the `form.` or `file.` location ninja puts in front. */
const fieldName = (path: string): string => path.replace(/^(form|file)\./, '');

/**
 * The file's text as `matchRecords` reads it, or null when it isn't UTF-8. `matchRecords` drops one
 * byte order mark itself, as the backend does, so the decoder keeps them all.
 */
function decode(bytes: ArrayBuffer): string | null {
	try {
		return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
	} catch {
		return null;
	}
}

export class UploadForm {
	readonly event: string;
	file = $state<File | null>(null);
	gameTarget = $state<GameTarget>(11);
	winBy = $state<WinBy>(2);
	/** The cap as typed. Empty means none. */
	scoreCap = $state('');
	location = $state('');
	errors = $state<FieldErrors>({});
	/** A problem that belongs to no field. The review shows it too, for a refused recording. */
	formError = $state<UploadFormError | null>(null);
	/** The review of a checked file, in the form's place, or null while the form shows. */
	review = $state.raw<Review | null>(null);
	checking = $state(false);
	recording = $state(false);
	/** The backend took the file, but its answer could not be read: nothing more to send. */
	received = $state(false);
	/** The reviewed file may be recorded: a try got no clear answer. */
	unsure = $state(false);
	/** The Event ended more than 30 days ago: the backend takes no more files for it. */
	windowClosed = $state(false);
	/** The backend took the reviewed file, so it is never sent again. */
	private taken = false;
	private gone = false;
	/** What the messages on the form are about. */
	private about = $state.raw<Chosen | null>(null);

	constructor(event: string) {
		this.event = event;
	}

	/** The id of a field's input, for labels and focus. */
	static fieldId(field: UploadField): string {
		return `upload-${field}`;
	}

	/**
	 * Moves focus to the first field with an error, once the page has updated, and brings its message
	 * into view. By itself a browser shows only the field, and the message can be behind the tab bar.
	 */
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
			const control = radio ?? element;
			// The label, the field and its message together. Large text can make them taller than the
			// room between the bars: then the message and the field come first.
			const message = document.getElementById(`${target}-error`);
			for (const part of [message?.parentElement, message, control]) {
				part?.scrollIntoView({ block: 'nearest' });
			}
			control?.focus({ preventScroll: true });
		});
	}

	private get chosen(): Chosen {
		return {
			file: this.file,
			gameTarget: this.gameTarget,
			winBy: this.winBy,
			scoreCap: this.scoreCap.trim(),
			location: this.location.trim()
		};
	}

	/** The message on the win by, or empty. It is about the margin it was given for, and no other. */
	get winByError(): string {
		return this.about?.winBy === this.winBy ? (this.errors.win_by ?? '') : '';
	}

	/** The message on the score cap, or empty. It is about that cap with that game target. */
	get scoreCapError(): string {
		const { gameTarget, scoreCap } = this.chosen;
		const same = this.about?.gameTarget === gameTarget && this.about.scoreCap === scoreCap;
		return same ? (this.errors.score_cap ?? '') : '';
	}

	/** Shows these errors and moves focus to the first. */
	private show(errors: FieldErrors, formError: UploadFormError | null = null): void {
		this.errors = errors;
		this.formError = formError;
		this.focusFirstError();
	}

	/** The copy for a refusal of either press: field messages, and a form message. */
	private refusal(error: unknown): { errors: FieldErrors; formError: UploadFormError | null } {
		const form = (message: string, twoFactorLink = false) => ({
			errors: {},
			formError: { message, twoFactorLink }
		});
		if (!isAppError(error)) return form(failureAdvice(null));
		if (error.kind === 'network') return form(NETWORK_PROBLEM);
		if (error.status === 413) return { errors: { file: FILE_TOO_LARGE }, formError: null };
		if (error.status === 404) return form(UPLOAD_GONE);
		if (error.status === 403 && error.code === MFA_REQUIRED) {
			return form(UPLOAD_NEEDS_TWO_FACTOR, session.mfaEnrolled !== true);
		}
		if (error.status === 409 && error.code === 'change_window_closed') {
			this.windowClosed = true;
			return form(CHANGES_CLOSED);
		}
		if (error.status === 422) {
			const errors: FieldErrors = {};
			const others: string[] = [];
			for (const [path, messages] of Object.entries(error.fields)) {
				const name = fieldName(path);
				if (!messages[0]) continue;
				if (isField(name)) errors[name] ??= messages[0];
				else others.push(messages[0]);
			}
			const none = Object.keys(errors).length === 0;
			const message = others[0] ?? (none ? error.message : null);
			return { errors, formError: message === null ? null : { message, twoFactorLink: false } };
		}
		return form(error.message);
	}

	/**
	 * The first press: asks the backend what the chosen file would do and opens the review. Nothing
	 * is recorded. A file that would fail as a whole stays on the form with its reason.
	 */
	async check(options: ApiOption = {}): Promise<CheckOutcome> {
		if (this.checking || this.review || this.received || this.windowClosed) {
			return { kind: 'busy' };
		}
		const chosen = this.chosen;
		const { file, gameTarget, winBy, location } = chosen;
		const scoreCap = capOf(chosen.scoreCap);
		const changed = () => !sameChoice(chosen, this.chosen);
		const before = sameChoice(this.about, chosen)
			? { errors: this.errors, formError: this.formError }
			: null;
		/** An answer about a file or option that the form doesn't have any more goes on no field. */
		const refuse = (kind: 'invalid' | 'failed', errors: FieldErrors): CheckOutcome => {
			if (changed()) return this.dropChanged();
			this.show(errors);
			return { kind };
		};
		this.checking = true;
		this.show({});
		this.about = chosen;
		try {
			// What needs no read of the file, so every message shows at once.
			const wrong: FieldErrors = {};
			if (!file) wrong.file = CHOOSE_FILE;
			else if (file.size > RESULTS_FILE_MAX_BYTES) wrong.file = FILE_TOO_LARGE;
			const wrongCap = scoreCapProblem(scoreCap, gameTarget);
			if (wrongCap !== null) wrong.score_cap = wrongCap;
			if (!file || Object.keys(wrong).length > 0) return refuse('invalid', wrong);
			// The only read of the file. The browser can't read one that changed or moved after it was
			// chosen, and may read one that changed as it is now, so everything after uses these bytes.
			const bytes = await file.arrayBuffer().catch(() => null);
			if (this.gone) return { kind: 'dropped' };
			if (!bytes) return refuse('invalid', { file: FILE_UNREADABLE });
			const text = decode(bytes);
			// A file that isn't UTF-8 is sent too: the backend says so, and the app has words for it.
			if (text !== null && countMatchRows(text) > RESULTS_FILE_MAX_ROWS) {
				return refuse('invalid', { file: TOO_MANY_ROWS });
			}
			const sent: ResultsUpload = Object.freeze({
				file: new File([bytes], file.name, { type: file.type }),
				gameTarget,
				winBy,
				scoreCap,
				location
			});
			const preview = await previewResultsFile(this.event, sent, options);
			if (this.gone) return { kind: 'dropped' };
			if (preview.error !== null) {
				return refuse('failed', { file: fileErrorCopy(preview.error) });
			}
			if (changed()) return this.dropChanged();
			this.review = Object.freeze({ sent, preview, rows: reviewRows(text, preview) });
			return { kind: 'review' };
		} catch (error) {
			if (this.gone || error instanceof AccountChanged) return { kind: 'dropped' };
			if (error instanceof ReauthCancelled) {
				// Nothing was checked, so what the form said of this file and these options still holds.
				if (before && !changed()) Object.assign(this, before);
				return { kind: 'cancelled' };
			}
			const { errors, formError } = this.refusal(error);
			if (Object.keys(errors).length > 0 && changed()) return this.dropChanged();
			this.show(errors, formError);
			return { kind: 'failed' };
		} finally {
			this.checking = false;
		}
	}

	private dropChanged(): CheckOutcome {
		this.show({}, { message: CHANGED_WHILE_CHECKING, twoFactorLink: false });
		this.about = this.chosen;
		return { kind: 'changed' };
	}

	/** The second press: records the reviewed file, with the bytes and options of the review. */
	async record(options: ApiOption = {}): Promise<RecordOutcome> {
		const review = this.review;
		if (!review || this.recording || this.taken || this.windowClosed) return { kind: 'busy' };
		this.recording = true;
		const before = this.formError;
		this.formError = null;
		try {
			const file = await createResultsFile(this.event, review.sent, options);
			this.taken = true;
			return this.gone ? { kind: 'dropped' } : { kind: 'uploaded', file };
		} catch (error) {
			if (this.gone || error instanceof AccountChanged) return { kind: 'dropped' };
			if (error instanceof ReauthCancelled) {
				// Nothing was sent, so what the review said before still holds.
				this.formError = before;
				return { kind: 'cancelled' };
			}
			// Taken, so never an invitation to send it again.
			if (error instanceof UploadAccepted) {
				this.taken = true;
				if (error.code) return { kind: 'accepted', code: error.code };
				this.received = true;
				this.unsure = true;
				this.problem(UPLOAD_ACCEPTED_UNREADABLE);
				return { kind: 'failed' };
			}
			// The file may have arrived though its answer did not. `two_factor_unread` is the app's own:
			// the backend refused the only send, and the prompt could not open.
			const answered =
				isAppError(error) &&
				error.kind !== 'network' &&
				((error.status ?? 500) < 500 || error.code === 'two_factor_unread');
			if (!answered) {
				this.unsure = true;
				this.problem(MAYBE_RECORDED);
				return { kind: 'failed' };
			}
			// The review has no fields, so a field's message stands by itself.
			const { errors, formError } = this.refusal(error);
			const field = UPLOAD_FIELDS.find((name) => errors[name]);
			const message = formError?.message ?? (field && errors[field]) ?? failureAdvice(null);
			// This press was refused, but an earlier one may have arrived.
			const advice = this.windowClosed ? MAYBE_RECORDED_CLOSED : MAYBE_RECORDED;
			this.show(
				{},
				{
					message,
					twoFactorLink: formError?.twoFactorLink ?? false,
					...(this.unsure ? { advice } : {})
				}
			);
			return { kind: 'failed' };
		} finally {
			this.recording = false;
		}
	}

	private problem(message: string): void {
		this.show({}, { message, twoFactorLink: false });
	}

	/**
	 * Ends the review and goes back to the form, with the options as they were and no file. It sends
	 * nothing. False while a recording is out: the app couldn't promise that nothing is recorded.
	 */
	cancel(): boolean {
		if (this.recording) return false;
		this.review = null;
		this.file = null;
		this.errors = {};
		this.formError = null;
		this.taken = false;
		this.unsure = false;
		return true;
	}

	/** The page has gone: forgets the file, and an answer that is still out changes nothing. */
	leave(): void {
		this.gone = true;
		this.review = null;
		this.file = null;
	}
}
