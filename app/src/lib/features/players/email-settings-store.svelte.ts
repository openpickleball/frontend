import { isAppError, toAppError, type AppErrorKind } from '#lib/api/index.js';
import { SavedChoices, messageOf } from './saved-choices.svelte.js';
import { fetchMyEmails, updateMyEmail } from './services.js';
import type { SettingsStatus } from './settings-store.svelte.js';
import type { EmailChoices, EmailKey } from './types.js';

export type EmailSettingsDeps = {
	/** `null` when the account has no player. Throws an `AppError` for other failures. */
	fetchMyEmails: (options?: { fresh?: boolean }) => Promise<EmailChoices | null>;
	updateMyEmail: (key: EmailKey, on: boolean) => Promise<EmailChoices>;
};

/**
 * Which emails the signed-in player gets, read with `GET me/player` and saved one at a time with
 * `PATCH me/player`. `status` is as in `SettingsStore`. The backend decides at any age, so
 * nothing here is locked.
 */
export class EmailSettingsStore {
	status = $state<SettingsStatus>('idle');
	/** The failed read's error code, such as `agreements_required`. Null otherwise. */
	errorCode = $state<string | null>(null);
	/** The failed read's kind: only `network` is about the connection. Null otherwise. */
	errorKind = $state<AppErrorKind | null>(null);

	#deps: EmailSettingsDeps;
	#run = 0;
	#emails = new SavedChoices<EmailChoices>();

	constructor(deps: Partial<EmailSettingsDeps> = {}) {
		this.#deps = {
			fetchMyEmails: deps.fetchMyEmails ?? fetchMyEmails,
			updateMyEmail: deps.updateMyEmail ?? updateMyEmail
		};
	}

	/** What the switches show. */
	get emails(): EmailChoices | null {
		return this.#emails.value;
	}

	/** Set when a change could not be saved. */
	get error(): string | null {
		return this.#emails.error;
	}

	async load(): Promise<void> {
		const run = ++this.#run;
		// The first read joins the nav's, which goes out as Settings opens. Try again asks again.
		const fresh = this.status !== 'idle';
		this.status = 'loading';
		this.errorCode = null;
		this.errorKind = null;
		this.#emails.drop();
		try {
			const emails = await this.#deps.fetchMyEmails({ fresh });
			if (run !== this.#run) return;
			if (!emails) {
				this.status = 'unavailable';
				return;
			}
			this.#emails.reset(emails);
			this.status = 'ready';
		} catch (error) {
			if (run !== this.#run) return;
			this.status = 'error';
			this.errorCode = isAppError(error) ? error.code : null;
			this.errorKind = toAppError(error).kind;
		}
	}

	/** Turn one email on or off. The switch moves at once, and goes back if the save fails. */
	async set(key: EmailKey, on: boolean): Promise<void> {
		await this.#emails.change(
			key,
			on,
			() => this.#deps.updateMyEmail(key, on),
			(answer) => answer[key],
			(error) => messageOf(error, key)
		);
	}
}
