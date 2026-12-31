import { canShareData, openShareMenu } from './share.js';

/** The text and link to share, and the words for what can go wrong. */
export type ShareOrCopyOptions = {
	/** Read on each press, because a part of it may still be loading when the button shows. */
	data: () => { text: string; url: string };
	/** What a copy puts on the clipboard. */
	copied: (data: { text: string; url: string }) => string;
	/** The share menu failed, and the next press copies. */
	menuFailed: string;
	/** Copying failed, and the text to copy by hand shows. */
	copyFailed: string;
};

/** One button that opens the share menu, or copies where there is none or it failed. */
export class ShareOrCopy {
	/** The share menu is open. */
	sharing = $state(false);
	copied = $state(false);
	/** The share menu failed, so a press copies from now on. */
	menuFailed = $state(false);
	/** What went wrong, and what to do. */
	problem = $state<string | null>(null);
	/** The text to copy by hand, once copying has failed. */
	byHand = $state<string | null>(null);
	#options: ShareOrCopyOptions;

	constructor(options: ShareOrCopyOptions) {
		this.#options = options;
	}

	async press(): Promise<void> {
		if (this.sharing) return;
		const data = this.#options.data();
		if (this.menuFailed || !canShareData(data)) {
			await this.#copy(this.#options.copied(data));
			return;
		}
		this.sharing = true;
		if (!(await openShareMenu(data))) {
			this.menuFailed = true;
			this.problem = this.#options.menuFailed;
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
			this.problem = this.#options.copyFailed;
			this.byHand = text;
		}
	}
}
