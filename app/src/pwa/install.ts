/**
 * Offers to install the app on a phone (frontend#579). Chromium browsers fire
 * `beforeinstallprompt` when the app can be installed, and the offer shows the browser's own
 * install dialog. iOS has no such event, so the offer says how to add the app to the home screen.
 * A dismissed offer stays away for 30 days on that device, under `install-dismissed` in local
 * storage (listed in the Privacy Policy's "Cookies and browser storage" section).
 */

export const INSTALL_DISMISSED_KEY = 'install-dismissed';

/** How long a dismissed offer stays away. */
export const DISMISS_FOR_MS = 30 * 24 * 60 * 60 * 1000;

/** The part of `beforeinstallprompt` the offer uses. TypeScript's DOM types do not have it. */
export interface InstallPromptEvent extends Event {
	prompt(): Promise<unknown>;
}

export type InstallOffer =
	/** Chromium: `install` opens the browser's install dialog. */
	| { kind: 'prompt'; install: () => Promise<void> }
	/** iOS: no dialog, only the steps. */
	| { kind: 'ios' };

export interface DeviceInfo {
	/** The main pointer is a finger: a phone or tablet. */
	touch: boolean;
	/** The page runs as the installed app. */
	standalone: boolean;
	userAgent: string;
	/** `navigator.maxTouchPoints`. iPadOS says it is a Mac, and only this tells them apart. */
	maxTouchPoints: number;
}

export function isIos({ userAgent, maxTouchPoints }: DeviceInfo): boolean {
	if (/iPhone|iPad|iPod/.test(userAgent)) return true;
	return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

/** Whether a dismissal saved at `dismissedAt` (local storage text) still holds at `now`. */
export function dismissedRecently(dismissedAt: string | null, now: number): boolean {
	if (dismissedAt === null) return false;
	const at = Number(dismissedAt);
	if (!Number.isFinite(at)) return false;
	return now - at < DISMISS_FOR_MS;
}

/** Whether to offer the install at all: a touch device, not installed, not dismissed lately. */
export function shouldOffer(device: DeviceInfo, dismissedAt: string | null, now: number): boolean {
	return device.touch && !device.standalone && !dismissedRecently(dismissedAt, now);
}

export interface InstallContext {
	window: Pick<Window, 'addEventListener' | 'matchMedia'>;
	navigator: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & { standalone?: boolean };
	storage: Pick<Storage, 'getItem' | 'setItem'> | null;
	now: () => number;
}

function readDismissed(storage: InstallContext['storage']): string | null {
	try {
		return storage?.getItem(INSTALL_DISMISSED_KEY) ?? null;
	} catch {
		// Storage can throw when the browser blocks it. Then the offer shows, as with no record.
		return null;
	}
}

/** Saves that the player dismissed the offer, so it stays away for 30 days. */
export function rememberDismissed(context: Pick<InstallContext, 'storage' | 'now'>): void {
	try {
		context.storage?.setItem(INSTALL_DISMISSED_KEY, String(context.now()));
	} catch {
		// Nothing saved: the offer comes back on the next visit.
	}
}

/**
 * Calls `offer` once, when the app can be installed on this phone. Calls `installed` when the
 * browser says the app was installed, so the offer can be taken away.
 */
export function watchInstall(
	context: InstallContext,
	offer: (offer: InstallOffer) => void,
	installed: () => void
): void {
	const device: DeviceInfo = {
		touch: context.window.matchMedia('(pointer: coarse)').matches,
		standalone:
			context.window.matchMedia('(display-mode: standalone)').matches ||
			context.navigator.standalone === true,
		userAgent: context.navigator.userAgent,
		maxTouchPoints: context.navigator.maxTouchPoints
	};
	if (!shouldOffer(device, readDismissed(context.storage), context.now())) return;

	if (isIos(device)) {
		offer({ kind: 'ios' });
		return;
	}

	context.window.addEventListener(
		'beforeinstallprompt',
		(event) => {
			// Keep the browser's own banner from showing, so the offer is the only one.
			event.preventDefault();
			const prompt = event as InstallPromptEvent;
			offer({
				kind: 'prompt',
				install: async () => {
					await prompt.prompt();
				}
			});
		},
		{ once: true }
	);
	context.window.addEventListener('appinstalled', installed, { once: true });
}
