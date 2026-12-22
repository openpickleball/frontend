import { isAppError, toAppError, type AppErrorKind } from '#lib/api/index.js';
import { SavedChoices, messageOf } from './saved-choices.svelte.js';
import { fetchMySettings, privacyField, updateMySettings } from './services.js';
import type { MySettings, MySettingsChange, Privacy, PrivacyKey } from './types.js';

/**
 * - `idle`: `load()` has not run.
 * - `loading`: asking the backend.
 * - `ready`: `displayName`, `nameLocked`, `pictureRelevant` and `privacy` are set.
 * - `unavailable`: `me/player` answered a 404 or 405, so there is no player to read.
 * - `error`: the backend could not be reached.
 */
export type SettingsStatus = 'idle' | 'loading' | 'ready' | 'unavailable' | 'error';

export type SettingsDeps = {
	/** `null` when `me/player` is not available. Throws an `AppError` for other failures. */
	fetchMySettings: (options?: { fresh?: boolean }) => Promise<MySettings | null>;
	updateMySettings: (change: MySettingsChange) => Promise<MySettings>;
};

/**
 * The signed-in player's name and privacy settings, read with `GET me/player` and saved with
 * `PATCH me/player`. The name comes from sign-up and can't be changed: only how it is shown
 * (`privacy.name`). The backend builds the name, decides what the player may change and checks
 * every value. This only shows what it answers.
 */
export class SettingsStore {
	/** The failed read's error code, such as `agreements_required`. Null otherwise. */
	errorCode = $state<string | null>(null);
	/** The failed read's kind: only `network` is about the connection. Null otherwise. */
	errorKind = $state<AppErrorKind | null>(null);
	status = $state<SettingsStatus>('idle');
	/** The name other players see, as the backend last sent it. */
	displayName = $state('');
	/** True while the name must stay "First L." (13 to 17). The backend decides. */
	nameLocked = $state(false);
	/**
	 * The player has a picture or may add one, from the read, so the Profile picture switch
	 * shows. The backend decides.
	 */
	pictureRelevant = $state(false);

	#deps: SettingsDeps;
	#run = 0;
	#privacy = new SavedChoices<Privacy>();

	constructor(deps: Partial<SettingsDeps> = {}) {
		this.#deps = {
			fetchMySettings: deps.fetchMySettings ?? fetchMySettings,
			updateMySettings: deps.updateMySettings ?? updateMySettings
		};
	}

	get privacy(): Privacy | null {
		return this.#privacy.value;
	}

	/** Set when a privacy change could not be saved. */
	get privacyError(): string | null {
		return this.#privacy.error;
	}

	async load(): Promise<void> {
		const run = ++this.#run;
		// The first read joins the one that found the player's code. Try again asks again.
		const fresh = this.status !== 'idle';
		this.status = 'loading';
		this.#privacy.drop();
		this.errorCode = null;
		this.errorKind = null;
		try {
			const settings = await this.#deps.fetchMySettings({ fresh });
			if (run !== this.#run) return;
			if (!settings) {
				this.status = 'unavailable';
				return;
			}
			this.#apply(settings);
			this.status = 'ready';
		} catch (error) {
			if (run !== this.#run) return;
			this.status = 'error';
			this.errorCode = isAppError(error) ? error.code : null;
			this.errorKind = toAppError(error).kind;
		}
	}

	/**
	 * Change one privacy setting: who may see a detail, or how the name is shown. Only that
	 * setting is sent. The switch moves at once. If the save fails, the switch goes back to what
	 * the backend last said.
	 *
	 * The backend may handle overlapping saves of different settings in either order, so an
	 * answer is the authority only for the setting it saved. Only that setting is taken from it,
	 * and for `name` also the name the backend built and its lock. An answer older than one
	 * already applied for the same setting is stale: it changes nothing, and the result is false,
	 * so the caller shows no name from it. Other settings come from their own answers or the load.
	 */
	async setPrivacy<K extends PrivacyKey>(key: K, value: Privacy[K]): Promise<boolean> {
		const settings = await this.#privacy.change(
			key,
			value,
			() => this.#deps.updateMySettings({ privacy: { [key]: value } }),
			(answer) => answer.privacy[key],
			(error) => messageOf(error, `privacy.${privacyField(key)}`)
		);
		if (!settings) return false;
		if (key === 'name') {
			this.displayName = settings.displayName;
			this.nameLocked = settings.nameLocked;
		}
		return true;
	}

	#apply(settings: MySettings): void {
		this.displayName = settings.displayName;
		this.nameLocked = settings.nameLocked;
		this.pictureRelevant = settings.pictureRelevant;
		this.#privacy.reset(settings.privacy);
	}
}
