import { describe, expect, it, vi } from 'vitest';
import {
	DISMISS_FOR_MS,
	INSTALL_DISMISSED_KEY,
	dismissedRecently,
	isIos,
	rememberDismissed,
	watchInstall,
	type InstallContext,
	type InstallOffer
} from './install';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/140 Mobile';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
const NOW = 1_800_000_000_000;

type Options = {
	userAgent?: string;
	touch?: boolean;
	standalone?: boolean;
	iosStandalone?: boolean;
	stored?: string | null;
};

function fakeContext(options: Options = {}) {
	const target = new EventTarget();
	const store = new Map<string, string>();
	if (options.stored != null) store.set(INSTALL_DISMISSED_KEY, options.stored);
	const context: InstallContext = {
		window: {
			addEventListener: target.addEventListener.bind(target),
			matchMedia: (query: string) =>
				({
					matches:
						query === '(pointer: coarse)'
							? (options.touch ?? true)
							: query === '(display-mode: standalone)'
								? (options.standalone ?? false)
								: false
				}) as MediaQueryList
		},
		navigator: {
			userAgent: options.userAgent ?? ANDROID,
			maxTouchPoints: options.userAgent === IPAD ? 5 : 0,
			standalone: options.iosStandalone
		},
		storage: {
			getItem: (key) => store.get(key) ?? null,
			setItem: (key, value) => void store.set(key, value)
		},
		now: () => NOW
	};
	return { context, target, store };
}

function installEvent() {
	const event = new Event('beforeinstallprompt', { cancelable: true });
	const prompt = vi.fn(() => Promise.resolve());
	return Object.assign(event, { prompt });
}

describe('isIos', () => {
	it('knows an iPhone and an iPad that says it is a Mac', () => {
		expect(isIos({ userAgent: IPHONE, maxTouchPoints: 5, touch: true, standalone: false })).toBe(
			true
		);
		expect(isIos({ userAgent: IPAD, maxTouchPoints: 5, touch: true, standalone: false })).toBe(
			true
		);
	});

	it('does not count Android or a Mac with no touch screen', () => {
		expect(isIos({ userAgent: ANDROID, maxTouchPoints: 5, touch: true, standalone: false })).toBe(
			false
		);
		expect(isIos({ userAgent: IPAD, maxTouchPoints: 0, touch: false, standalone: false })).toBe(
			false
		);
	});
});

describe('dismissedRecently', () => {
	it('holds for 30 days, then lets the offer back', () => {
		expect(dismissedRecently(null, NOW)).toBe(false);
		expect(dismissedRecently(String(NOW - DISMISS_FOR_MS + 1), NOW)).toBe(true);
		expect(dismissedRecently(String(NOW - DISMISS_FOR_MS), NOW)).toBe(false);
	});

	it('ignores a value it cannot read', () => {
		expect(dismissedRecently('later', NOW)).toBe(false);
	});
});

describe('watchInstall', () => {
	it('offers the browser install dialog on Android when the browser allows it', async () => {
		const { context, target } = fakeContext();
		const offers: InstallOffer[] = [];
		watchInstall(context, (offer) => offers.push(offer), vi.fn());
		expect(offers).toEqual([]);

		const event = installEvent();
		target.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(true);
		expect(offers).toHaveLength(1);
		const [offer] = offers;
		if (offer.kind !== 'prompt') throw new Error('expected a prompt offer');
		await offer.install();
		expect(event.prompt).toHaveBeenCalledOnce();
	});

	it('gives the steps on iOS at once', () => {
		const { context } = fakeContext({ userAgent: IPHONE });
		const offer = vi.fn();
		watchInstall(context, offer, vi.fn());
		expect(offer).toHaveBeenCalledWith({ kind: 'ios' });
	});

	it('takes the offer away when the app is installed', () => {
		const { context, target } = fakeContext();
		const installed = vi.fn();
		watchInstall(context, vi.fn(), installed);
		target.dispatchEvent(new Event('appinstalled'));
		expect(installed).toHaveBeenCalledOnce();
	});

	it.each<[string, Options]>([
		['without a touch screen', { touch: false }],
		['in the installed app', { standalone: true }],
		['in the installed app on iOS', { userAgent: IPHONE, iosStandalone: true }],
		['within 30 days of a dismissal', { stored: String(NOW - 1000) }]
	])('does not offer %s', (_, options) => {
		const { context, target } = fakeContext(options);
		const offer = vi.fn();
		watchInstall(context, offer, vi.fn());
		target.dispatchEvent(installEvent());
		expect(offer).not.toHaveBeenCalled();
	});

	it('offers again after 30 days', () => {
		const { context } = fakeContext({ userAgent: IPHONE, stored: String(NOW - DISMISS_FOR_MS) });
		const offer = vi.fn();
		watchInstall(context, offer, vi.fn());
		expect(offer).toHaveBeenCalledOnce();
	});

	it('still offers when storage throws', () => {
		const { context } = fakeContext({ userAgent: IPHONE });
		context.storage = {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('blocked');
			}
		};
		const offer = vi.fn();
		watchInstall(context, offer, vi.fn());
		expect(offer).toHaveBeenCalledOnce();
		expect(() => rememberDismissed(context)).not.toThrow();
	});
});

describe('rememberDismissed', () => {
	it('saves the time of the dismissal', () => {
		const { context, store } = fakeContext();
		rememberDismissed(context);
		expect(store.get(INSTALL_DISMISSED_KEY)).toBe(String(NOW));
	});
});
