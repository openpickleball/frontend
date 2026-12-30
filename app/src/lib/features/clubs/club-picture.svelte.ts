import { MFA_REQUIRED, toAppError } from '#lib/api/index.js';
import { AccountChanged } from '#lib/features/organizer/index.js';
import type { PictureOutcome } from '#lib/features/players/index.js';
import { PICTURE_BLOCKED, notSentProblem, pictureProblem } from './picture-copy.js';
import { UnclearPictureChange, removeClubPicture, uploadClubPicture } from './picture-services.js';

export type ClubPictureDeps = {
	/** From `watchSameAccount`. */
	stillSameAccount: () => Promise<boolean>;
	upload?: (club: string, file: Blob) => Promise<void>;
	remove?: (club: string) => Promise<void>;
};

/** Refusals about the club or the account: another file can't help. */
const FINAL = new Set<number | null>([403, 404, 409]);

/**
 * The changes of one club's picture on its admin page, one at a time. The picture itself is in
 * `session.clubs`, which the calls keep current. This holds what the page says about them, for one
 * visit. The backend decides every change.
 */
export class ClubPictureChange {
	busy = $state(false);
	/** Moderators stopped the club's uploads, as the backend just said. */
	blocked = $state(false);
	/** The backend asked for two-factor. */
	needsTwoFactor = $state(false);
	#error = $state<string | null>(null);
	#gone = false;
	#club: string;
	#deps: Required<ClubPictureDeps>;

	constructor(club: string, deps: ClubPictureDeps) {
		this.#club = club;
		this.#deps = { upload: uploadClubPicture, remove: removeClubPicture, ...deps };
	}

	/** Why the last change failed, or that uploads are blocked. */
	get error(): string | null {
		return this.#error ?? (this.blocked ? PICTURE_BLOCKED : null);
	}

	/** Forget the last failure: the player starts another change. */
	clear(): void {
		this.#error = null;
		this.needsTwoFactor = false;
	}

	async upload(file: Blob): Promise<PictureOutcome> {
		return this.#send('upload', () => this.#deps.upload(this.#club, file));
	}

	/** True when the picture is gone. */
	async remove(): Promise<boolean> {
		return (await this.#send('removal', () => this.#deps.remove(this.#club))) === 'saved';
	}

	/** The page went away: nothing more is sent, and an answer that is still out changes nothing here. */
	cancel(): void {
		this.#gone = true;
	}

	/**
	 * May the change be sent? The crop takes a while to encode, so the page can be gone by now, and
	 * another tab can have signed another account in. Then it is `over`, with nothing to say. When
	 * nobody can tell who is signed in, nothing was sent either, so another try can help.
	 */
	async #mayStart(): Promise<true | PictureOutcome> {
		if (this.#gone) return 'over';
		try {
			return (await this.#deps.stillSameAccount()) && !this.#gone ? true : 'over';
		} catch (cause) {
			if (this.#gone) return 'over';
			this.#error = notSentProblem(toAppError(cause));
			return 'retry';
		}
	}

	async #send(kind: 'upload' | 'removal', change: () => Promise<void>): Promise<PictureOutcome> {
		if (this.busy) return 'retry';
		this.busy = true;
		this.clear();
		try {
			const start = await this.#mayStart();
			if (start !== true) return start;
			await change();
			return this.#gone ? 'over' : 'saved';
		} catch (cause) {
			if (this.#gone || cause instanceof AccountChanged) return 'over';
			const error = toAppError(cause);
			if (error.code === MFA_REQUIRED) this.needsTwoFactor = true;
			else if (error.code === 'picture_upload_blocked') this.blocked = true;
			else this.#error = pictureProblem(error, kind);
			const over = error instanceof UnclearPictureChange || FINAL.has(error.status);
			return over ? 'over' : 'retry';
		} finally {
			this.busy = false;
		}
	}
}
