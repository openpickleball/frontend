import {
	AGREEMENTS_REQUIRED,
	MFA_REQUIRED,
	REAUTHENTICATION_REQUIRED,
	failureAdvice,
	isAppError,
	toAppError,
	waitText,
	type AppErrorKind
} from '#lib/api/index.js';
import type { PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from './my-code.svelte.js';
import {
	PICTURE_FORBIDDEN,
	PICTURE_UNAVAILABLE,
	PICTURE_UNUSABLE,
	pictureThrottled
} from './profile-copy.js';
import {
	fetchMyProfile,
	removeMyEstimate,
	removeMyPicture,
	updateMyPlace,
	uploadMyPicture
} from './services.js';
import type { MyProfile, Picture, PlaceChange } from './types.js';

/**
 * - `idle`: `load()` has not run.
 * - `loading`: asking the backend.
 * - `ready`: `profile` is set.
 * - `unavailable`: `me/player` answered a 404 or 405, so there is no player to read.
 * - `error`: the backend could not be reached.
 */
export type ProfileStatus = 'idle' | 'loading' | 'ready' | 'unavailable' | 'error';

export type ProfileDeps = {
	/** `null` when `me/player` is not available. Throws an `AppError` for other failures. */
	fetchMyProfile: (options?: { fresh?: boolean }) => Promise<MyProfile | null>;
	updateMyPlace: (change: PlaceChange) => Promise<MyProfile>;
	/** `POST me/player/picture` with the cropped square. Answers the whole profile. */
	uploadMyPicture: (file: Blob) => Promise<MyProfile>;
	/** `DELETE me/player/picture`. */
	removeMyPicture: () => Promise<void>;
	/** `PATCH me/player` with a null estimate. Answers the estimate held now. */
	removeMyEstimate: () => Promise<string | null>;
	/** The account signed in now, or `null` when nobody is. */
	account: () => string | null;
	/** The signed-in player's code as the nav knows it, or `null`. */
	ownCode: () => PlayerCode | null;
	/** Show a new picture (null for none) in Home's header and the account tab and menu. */
	showPicture: (code: PlayerCode, picture: Picture | null) => void;
};

/** What a picture upload or removal changes in the profile. */
type PictureChange = Pick<MyProfile, 'picture'> & Partial<Pick<MyProfile, 'pictureUploadAllowed'>>;

/** A message under the city field. The field shows the city and region as one. */
export type PlaceErrors = { city?: string; region?: string };

/** For a fault in the app itself. A lost connection is an `AppError` with its own message. */
const FALLBACK = `We couldn't save that. ${failureAdvice(null)}`;

function signedInAccount(): string | null {
	return session.isSignedIn ? session.email : null;
}

/**
 * The signed-in player's profile details, read with `GET me/player`, and where they play, saved
 * with `PATCH me/player`. It also changes the picture and removes the estimated rating. The backend
 * refuses a change to the rest (ADR 0062) and checks every value. This only shows what it answers.
 *
 * Each read and save notes the account signed in when it is sent. An answer that comes back
 * after a sign-out, or after another account signed in, changes nothing.
 */
export class ProfileStore {
	status = $state<ProfileStatus>('idle');
	/** With `error`: the failed read's kind. Only `network` is about the connection. */
	errorKind = $state<AppErrorKind | null>(null);
	profile = $state<MyProfile | null>(null);
	/** The backend's messages for the city and region, from a refused save. */
	errors = $state<PlaceErrors>({});
	/** Why a save failed, when it is not about the city or region. */
	formError = $state<string | null>(null);
	saving = $state(false);
	/** A picture upload or removal is in flight. The UI disables Save and shows a spinner. */
	pictureBusy = $state(false);
	/** Why the last picture upload or removal failed, in words for the player. */
	pictureError = $state<string | null>(null);
	/** The removal of the player's estimated rating is in flight. */
	estimateBusy = $state(false);
	/** Why the last removal of the estimate failed, in words for the player. */
	estimateError = $state<string | null>(null);

	/** The player's picture, or null for none (initials). */
	get picture(): Picture | null {
		return this.profile?.picture ?? null;
	}

	#deps: ProfileDeps;
	#run = 0;
	/** Counts picture changes, from when each starts, so a place answer knows if one overlapped. */
	#pictureChanges = 0;

	constructor(deps: Partial<ProfileDeps> = {}) {
		this.#deps = {
			fetchMyProfile: deps.fetchMyProfile ?? fetchMyProfile,
			updateMyPlace: deps.updateMyPlace ?? updateMyPlace,
			uploadMyPicture: deps.uploadMyPicture ?? ((file) => uploadMyPicture(file)),
			removeMyPicture: deps.removeMyPicture ?? (() => removeMyPicture()),
			removeMyEstimate: deps.removeMyEstimate ?? (() => removeMyEstimate()),
			account: deps.account ?? signedInAccount,
			ownCode: deps.ownCode ?? (() => myCode.code),
			showPicture: deps.showPicture ?? ((code, picture) => myCode.showPicture(code, picture))
		};
	}

	/** Is the account that sent a call gone? Then its answer belongs to nobody here. */
	#changed(sentBy: string | null): boolean {
		const now = this.#deps.account();
		return now === null || now !== sentBy;
	}

	async load(): Promise<void> {
		const run = ++this.#run;
		const sentBy = this.#deps.account();
		// The first read joins the one that found the player's code. Try again asks again.
		const fresh = this.status !== 'idle';
		this.status = 'loading';
		this.errorKind = null;
		this.errors = {};
		this.formError = null;
		try {
			const profile = await this.#deps.fetchMyProfile({ fresh });
			if (run !== this.#run || this.#changed(sentBy)) return;
			if (!profile) {
				this.status = 'unavailable';
				return;
			}
			this.profile = profile;
			this.status = 'ready';
		} catch (error) {
			if (run !== this.#run || this.#changed(sentBy)) return;
			this.status = 'error';
			this.errorKind = toAppError(error).kind;
		}
	}

	/**
	 * Save where the player plays. True when the backend saved it and the answer is shown, so the
	 * caller can say so. False when it was refused, failed, or its answer was dropped.
	 */
	async savePlace(change: PlaceChange): Promise<boolean> {
		if (this.saving) return false;
		const sentBy = this.#deps.account();
		if (sentBy === null) return false;
		const run = this.#run;
		const pictureChanges = this.#pictureChanges;
		// A picture change already in flight may commit after this answer is built.
		const pictureInFlight = this.pictureBusy;
		const code = this.#deps.ownCode();
		this.saving = true;
		this.errors = {};
		this.formError = null;
		try {
			const answer = await this.#deps.updateMyPlace(change);
			if (run !== this.#run || this.#changed(sentBy) || !this.profile) return false;
			const before = this.profile.picture;
			if (pictureInFlight || pictureChanges !== this.#pictureChanges) {
				// A picture change was in flight or started meanwhile: its answer is newer, so take
				// only the place.
				this.profile = { ...this.profile, city: answer.city, region: answer.region };
				return true;
			}
			// Nothing about the picture was sent meanwhile, so this answer is the freshest read of it
			// too, such as a picture a moderator removed.
			this.profile = {
				...this.profile,
				city: answer.city,
				region: answer.region,
				picture: answer.picture,
				pictureUploadAllowed: answer.pictureUploadAllowed
			};
			if (code && !samePicture(before, answer.picture))
				this.#deps.showPicture(code, answer.picture);
			return true;
		} catch (error) {
			if (run !== this.#run || this.#changed(sentBy)) return false;
			this.#showError(error);
			return false;
		} finally {
			this.saving = false;
		}
	}

	/**
	 * Save the cropped square as the player's picture. True when the backend saved it and the
	 * answer is shown, so the caller can toast "Picture saved". False when it was refused, failed,
	 * or its answer was dropped (`pictureError` says why, when there is a reason to show).
	 */
	async uploadPicture(file: Blob): Promise<boolean> {
		return this.#changePicture(async () => {
			const answer = await this.#deps.uploadMyPicture(file);
			return { picture: answer.picture, pictureUploadAllowed: answer.pictureUploadAllowed };
		});
	}

	/** Remove the player's picture. True when it is gone and shown so, as `uploadPicture`. */
	async removePicture(): Promise<boolean> {
		return this.#changePicture(async () => {
			await this.#deps.removeMyPicture();
			return { picture: null };
		});
	}

	/**
	 * Remove the player's own estimated rating, for good. True when it is gone and shown so. False
	 * when it failed (`estimateError` says why) or its answer was dropped, as in `savePlace`. The
	 * answer changes only the estimate, and no other answer touches it, so an older one can't bring
	 * it back.
	 */
	async removeEstimate(): Promise<boolean> {
		if (this.estimateBusy || !this.profile) return false;
		const sentBy = this.#deps.account();
		if (sentBy === null) return false;
		const run = this.#run;
		this.estimateBusy = true;
		this.estimateError = null;
		try {
			const estimatedRating = await this.#deps.removeMyEstimate();
			if (run !== this.#run || this.#changed(sentBy) || !this.profile) return false;
			this.profile = { ...this.profile, estimatedRating };
			return true;
		} catch (error) {
			if (run !== this.#run || this.#changed(sentBy)) return false;
			this.estimateError = saveErrorText(error);
			return false;
		} finally {
			this.estimateBusy = false;
		}
	}

	/** Forget the last picture change's message, such as when the player picks another file. */
	clearPictureError(): void {
		this.pictureError = null;
	}

	/**
	 * Send one picture change and show its answer. As `savePlace`, an answer that lands after a
	 * sign-out, another account's sign-in or a newer load changes nothing. The new picture goes to
	 * the nav with the code the change was sent for, so the nav drops it if that code is gone.
	 *
	 * The answer changes only the picture fields of the profile as it is when the answer lands, so
	 * a place saved while the change was in flight stays.
	 */
	async #changePicture(send: () => Promise<PictureChange>): Promise<boolean> {
		if (this.pictureBusy || !this.profile) return false;
		const sentBy = this.#deps.account();
		if (sentBy === null) return false;
		const run = this.#run;
		const code = this.#deps.ownCode();
		this.#pictureChanges++;
		this.pictureBusy = true;
		this.pictureError = null;
		try {
			const change = await send();
			if (run !== this.#run || this.#changed(sentBy) || !this.profile) return false;
			this.profile = { ...this.profile, ...change };
			// No code yet means the nav has no player to show a picture for. It gets the picture
			// from its own read of the code when it loads.
			if (code) this.#deps.showPicture(code, change.picture);
			return true;
		} catch (error) {
			if (run !== this.#run || this.#changed(sentBy)) return false;
			this.pictureError = pictureErrorText(error);
			// The backend no longer lets this player add a picture: read the profile again, so the
			// buttons follow `pictureUploadAllowed`.
			if (isPictureRefusal(error)) await this.#refresh(run, sentBy);
			return false;
		} finally {
			this.pictureBusy = false;
		}
	}

	/**
	 * Read the profile again without the loading state, so the page stays on screen. Only the
	 * picture fields are taken, so the buttons follow `pictureUploadAllowed` and a place saved
	 * meanwhile stays.
	 */
	async #refresh(run: number, sentBy: string): Promise<void> {
		try {
			const read = await this.#deps.fetchMyProfile({ fresh: true });
			if (run !== this.#run || this.#changed(sentBy) || !read || !this.profile) return;
			this.profile = {
				...this.profile,
				picture: read.picture,
				pictureUploadAllowed: read.pictureUploadAllowed
			};
		} catch {
			// The message already shown stands. A later load reports any failure.
		}
	}

	/** Forget the last save's messages, such as when the player changes the field. */
	clearErrors(): void {
		this.errors = {};
		this.formError = null;
	}

	#showError(error: unknown): void {
		if (isAppError(error) && error.status === 422) {
			const city = error.fields.city?.[0];
			const region = error.fields.region?.[0];
			const errors: PlaceErrors = {};
			if (city) errors.city = city;
			if (region) errors.region = region;
			this.errors = errors;
			const other = Object.entries(error.fields).find(
				([field]) => field !== 'city' && field !== 'region'
			)?.[1]?.[0];
			if (other) this.formError = other;
			else if (!city && !region) this.formError = error.message || FALLBACK;
			return;
		}
		this.formError = saveErrorText(error);
	}
}

/** The words for a failed save that is not about one field. */
function saveErrorText(error: unknown): string {
	if (!isAppError(error)) return FALLBACK;
	if (error.status === 429)
		return `Too many changes. Try again ${waitText(error.retryAfter ?? null)}.`;
	return error.message || FALLBACK;
}

/** The 403 codes that ask the player to do something first, not a refusal of pictures. */
const ASKS_FIRST = new Set([MFA_REQUIRED, AGREEMENTS_REQUIRED, REAUTHENTICATION_REQUIRED]);

/**
 * The plain 403: the backend does not let this player add a picture now. A 403 for two-factor,
 * the updated terms, a recent sign-in or the session check is not one, and says what to do.
 */
function isPictureRefusal(error: unknown): boolean {
	return (
		isAppError(error) &&
		error.status === 403 &&
		error.kind === 'forbidden' &&
		!ASKS_FIRST.has(error.code)
	);
}

/** Do two pictures have the same address? Both none counts as the same. */
function samePicture(a: Picture | null, b: Picture | null): boolean {
	return a?.small === b?.small && a?.large === b?.large;
}

/** The words for a failed picture upload or removal. */
function pictureErrorText(error: unknown): string {
	if (!isAppError(error)) return FALLBACK;
	if (error.kind === 'network') return error.message || FALLBACK;
	if (isPictureRefusal(error)) return PICTURE_FORBIDDEN;
	switch (error.status) {
		case 413:
		case 422:
			return PICTURE_UNUSABLE;
		case 429:
			return pictureThrottled(waitText(error.retryAfter ?? null));
	}
	if (error.status !== null && error.status >= 500) return PICTURE_UNAVAILABLE;
	return error.message || FALLBACK;
}
