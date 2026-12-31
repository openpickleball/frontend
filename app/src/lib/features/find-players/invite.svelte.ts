/**
 * The invite for a friend who isn't on OPEN yet (frontend#899): the message, the link, and what a
 * press of its button does. OPEN sends nothing and keeps nothing about the friend. The message is
 * a constant, so the name that was searched can't get in.
 */
import { profileLink } from '#lib/features/players/index.js';
import { ShareOrCopy } from '#lib/ui/share-or-copy.svelte.js';

/** What is true of ratings today. The page a new player gets from the link says that matches are permanent. */
const TODAY = 'Today every rating is a pilot rating, and it can change.';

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

/** The button's state: shares the invite, or copies it where the device can't share. */
export class Invite extends ShareOrCopy {
	constructor(code: () => string | null) {
		super({
			data: () => ({ text: INVITE_TEXT, url: inviteLink(code()) }),
			copied: ({ text, url }) => `${text}\n${url}`,
			menuFailed: "We couldn't open the share menu. Copy the invite instead.",
			copyFailed: "Couldn't copy. Select the invite and copy it by hand."
		});
	}

	get label(): string {
		return this.menuFailed ? 'Copy the invite' : 'Invite them to OPEN';
	}
}
