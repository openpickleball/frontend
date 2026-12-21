import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import { ROUTES } from '#lib/domain/index.js';
import { simpleViewOffered } from './flag.js';

/** The device's choice: `localStorage` `simple-view` = `on`. Turning it off removes the name. */
export const SIMPLE_VIEW_STORAGE_KEY = 'simple-view';

/**
 * The note on the standard Home, once a player said No thanks or turned Simple view on:
 * `localStorage` `simple-view-note` = `dismissed`. It is never removed, so the note does not come
 * back on this device.
 */
export const SIMPLE_VIEW_NOTE_STORAGE_KEY = 'simple-view-note';

type ChoiceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type SimpleViewPath = (typeof ROUTES)['simpleViewOn' | 'settings'];

/** What the choice needs from the device, so a test can hand it a made-up one. */
export interface SimpleViewDevice {
	/** The device's storage, or null where there is none. */
	storage: () => ChoiceStorage | null;
	/** Whether Simple view is offered in this build (`simpleViewOffered`). */
	offered: boolean;
	/** Opens a page of the app. */
	open: (path: SimpleViewPath) => Promise<void>;
	/** The current page's path. */
	here: () => string;
}

function readChoice(storage: ChoiceStorage | null): boolean {
	try {
		return storage?.getItem(SIMPLE_VIEW_STORAGE_KEY) === 'on';
	} catch {
		// Blocked storage: the standard view.
		return false;
	}
}

function readNoteDismissed(storage: ChoiceStorage | null): boolean {
	try {
		return storage?.getItem(SIMPLE_VIEW_NOTE_STORAGE_KEY) === 'dismissed';
	} catch {
		// Blocked storage: the note shows, and No thanks hides it for the visit.
		return false;
	}
}

/**
 * Simple view on this device (frontend#758). A device setting, like the theme: it survives a sign
 * out and an account switch, and other open tabs are not kept in step.
 */
export class SimpleView {
	/** Turned on on this device. Read once, when the store is made. */
	chosen = $state(false);
	/** Set by `turnOff()`, so Settings says it is off. Read and cleared by the Display section. */
	offNote = $state(false);
	/** The Home note was dismissed on this device, or Simple view was turned on here. */
	noteDismissed = $state(false);

	#device: SimpleViewDevice;

	constructor(device: SimpleViewDevice) {
		this.#device = device;
		const storage = device.storage();
		this.chosen = readChoice(storage);
		this.noteDismissed = readNoteDismissed(storage);
	}

	/** Simple view is showing: offered and turned on. Simple pages read only this. */
	get active(): boolean {
		return this.#device.offered && this.chosen;
	}

	/** The standard Home shows its note: offered, not on, and not dismissed on this device. */
	get noteShown(): boolean {
		return this.#device.offered && !this.chosen && !this.noteDismissed;
	}

	/** No thanks on the Home note: stores it, so the note does not come back on this device. */
	dismissNote(): void {
		this.#write((storage) => storage.setItem(SIMPLE_VIEW_NOTE_STORAGE_KEY, 'dismissed'));
		this.noteDismissed = true;
	}

	/**
	 * Stores the choice and opens the "Simple view is on" page. Nothing where it is not offered.
	 * Also dismisses the Home note, wherever it is turned on, so the note does not come back.
	 */
	async turnOn(): Promise<void> {
		if (!this.#device.offered) return;
		this.#write((storage) => storage.setItem(SIMPLE_VIEW_STORAGE_KEY, 'on'));
		this.dismissNote();
		this.chosen = true;
		this.offNote = false;
		await this.#device.open(ROUTES.simpleViewOn);
	}

	/** Removes the choice and goes to Settings, which says it is off. */
	async turnOff(): Promise<void> {
		this.#write((storage) => storage.removeItem(SIMPLE_VIEW_STORAGE_KEY));
		this.chosen = false;
		this.offNote = true;
		if (this.#device.here() !== resolve(ROUTES.settings)) await this.#device.open(ROUTES.settings);
	}

	#write(change: (storage: ChoiceStorage) => void) {
		try {
			const storage = this.#device.storage();
			if (storage) change(storage);
		} catch {
			// Blocked storage: the view still changes for this visit.
		}
	}
}

function deviceStorage(): ChoiceStorage | null {
	// No window in node (the server render in tests): no storage, and no warning from Node's own.
	if (typeof window === 'undefined') return null;
	try {
		return window.localStorage;
	} catch {
		return null;
	}
}

/**
 * The app's choice. Made when this module loads, before the root layout's first render, so the
 * stored view is the first one drawn: the app has no server render, so nothing is drawn before.
 */
export const simpleView = new SimpleView({
	storage: deviceStorage,
	offered: simpleViewOffered,
	open: (path) => goto(resolve(path)),
	here: () => page.url.pathname
});
