/**
 * The invite for a friend who isn't on OPEN yet (frontend#899): the message, the link, and what a
 * press of its button does. OPEN sends nothing and keeps nothing about the friend. The message is
 * a constant, so the name that was searched can't get in.
 */
import { PILOT_OPEN } from '#lib/pilot.js';
import { profileLink } from '#lib/features/players/index.js';
import { canShareData, openShareMenu } from '#lib/ui/share.js';

/** What is true of ratings and accounts today. It follows the pilot setting (frontend#911). */
const TODAY = PILOT_OPEN
	? 'Today every rating is a pilot rating, and it can change. Confirmed matches will count when official ratings launch.'
	: "Today every rating is a demonstration. All accounts and matches will be erased before OPEN's pilot opens, so you'll need to sign up again then.";

export const INVITE_TEXT = `Join me on OPEN, the free, open-source pickleball rating system. Create an account and we can record our matches together. ${TODAY}`;

/** What a page says over the button. It never says that the friend isn't on OPEN: they may be hidden. */
export const INVITE_HELP = {
	record:
		"Not on OPEN yet? They need an account before you can add them. The players and scores you've entered stay here until you close the app or sign out, so you can come back and finish.",
	/** While a refused match is fixed: a return starts from the refused copy again. */
	fixing:
		"Not on OPEN yet? They need an account before you can add them. The match as you first entered it stays on this device, so you can come back to fix it. Changes you make here aren't kept.",
	search: 'Not on OPEN yet? They need an account before you can find them here.'
} as const;

/** The player's own profile, where a friend can sign up. Create account while no code is known. */
export const inviteLink = (code: string | null): string =>
	code ? profileLink(code) : 'https://app.openpb.org/account/signup';

export class Invite {
	/** The share menu is open. */
	sharing = $state(false);
	copied = $state(false);
	/** What went wrong, and what to do. */
	problem = $state<string | null>(null);
	/** The message and link to copy by hand, once copying has failed. */
	byHand = $state<string | null>(null);
	#shareFailed = $state(false);
	#code: () => string | null;

	/** `code` is read on each press, because it may still be loading when the button shows. */
	constructor(code: () => string | null) {
		this.#code = code;
	}

	get label(): string {
		return this.#shareFailed ? 'Copy the invite' : 'Invite them to OPEN';
	}

	/** Share the invite, or copy it where the device can't share or its share menu failed. */
	async press(): Promise<void> {
		if (this.sharing) return;
		const url = inviteLink(this.#code());
		const data = { text: INVITE_TEXT, url };
		if (this.#shareFailed || !canShareData(data)) {
			await this.#copy(`${INVITE_TEXT}\n${url}`);
			return;
		}
		this.sharing = true;
		if (!(await openShareMenu(data))) {
			this.#shareFailed = true;
			this.problem = "We couldn't open the share menu. Copy the invite instead.";
		}
		this.sharing = false;
	}

	async #copy(text: string): Promise<void> {
		this.copied = false;
		this.problem = null;
		this.byHand = null;
		try {
			await navigator.clipboard.writeText(text);
			this.copied = true;
		} catch {
			this.problem = "Couldn't copy. Select the invite and copy it by hand.";
			this.byHand = text;
		}
	}
}
