import { isAppError } from '#lib/api/index.js';
import {
	getPushConfig as appGetConfig,
	registerPushSubscription as appRegister,
	removePushSubscription as appRemove,
	type PushConfig,
	type PushSubscriptionBody
} from './services.js';

/**
 * Where "Allow notifications on this device" stands (frontend#340).
 *
 * - `checking`: not read yet. Settings shows nothing.
 * - `hidden`: this browser has no web push. Settings shows nothing.
 * - `ios-install`: iPhone or iPad in the browser. Push works only once the app is on the Home
 *   Screen, so Settings says how.
 * - `unavailable`: the backend's push is off (`get_push_config`).
 * - `blocked`: the browser blocks notifications for the site. Only the browser can change it.
 * - `off` and `on`: the player's choice on this device.
 */
export type DevicePushStatus =
	'checking' | 'hidden' | 'ios-install' | 'unavailable' | 'blocked' | 'off' | 'on';

/** What the switch failed to do, for the message next to it. */
export type DevicePushError = 'turn-on' | 'turn-off';

/** The part of `PushSubscription` the app uses. */
export interface DeviceSubscription {
	readonly endpoint: string;
	readonly options: { readonly applicationServerKey: ArrayBuffer | null };
	toJSON(): PushSubscriptionJSON;
	unsubscribe(): Promise<boolean>;
}

/** The part of `PushManager` the app uses. */
export interface DevicePushManager {
	getSubscription(): Promise<DeviceSubscription | null>;
	subscribe(options: PushSubscriptionOptionsInit): Promise<DeviceSubscription>;
}

/** The browser, swappable in tests. */
export interface PushPlatform {
	/** The browser has service workers, `PushManager` and `Notification`. */
	supported(): boolean;
	/** An iPhone or iPad, whatever the browser. */
	ios(): boolean;
	/** The page runs as the installed app. */
	standalone(): boolean;
	permission(): NotificationPermission;
	requestPermission(): Promise<NotificationPermission>;
	/** The push manager of the worker that controls the site, or null when there is none. */
	pushManager(): Promise<DevicePushManager | null>;
}

/** The calls to the backend, swappable in tests. */
export interface DevicePushApi {
	config(): Promise<PushConfig>;
	register(subscription: PushSubscriptionBody): Promise<void>;
	remove(endpoint: string): Promise<void>;
}

/** What `deviceStatus` decides from. */
export interface DeviceFacts {
	supported: boolean;
	ios: boolean;
	standalone: boolean;
	/** The backend's push config, or null when it could not be read. */
	config: PushConfig | null;
	permission: NotificationPermission;
	subscribed: boolean;
}

/**
 * The status from what the browser and the backend say. No push and an iPhone or iPad in the
 * browser asks for the Home Screen (iOS has push only there). A config that could not be read
 * does not hide the choice: turning it on reads it again.
 */
export function deviceStatus(facts: DeviceFacts): DevicePushStatus {
	if (!facts.supported) return facts.ios && !facts.standalone ? 'ios-install' : 'hidden';
	if (facts.config && !facts.config.enabled) return 'unavailable';
	if (facts.permission === 'denied') return 'blocked';
	return facts.permission === 'granted' && facts.subscribed ? 'on' : 'off';
}

/** iOS, including iPadOS, which says it is a Mac and only has touch points to tell it apart. */
export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
	if (/iPhone|iPad|iPod/.test(userAgent)) return true;
	return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

/** The backend's key, urlsafe base64 without padding, as the bytes `subscribe()` takes. */
export function keyBytes(key: string): Uint8Array<ArrayBuffer> {
	const base64 = key.replace(/-/g, '+').replace(/_/g, '/');
	const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
	const text = atob(padded);
	const bytes = new Uint8Array(text.length);
	for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
	return bytes;
}

function sameKey(a: ArrayBuffer | null, b: Uint8Array): boolean {
	if (!a || a.byteLength !== b.byteLength) return false;
	const view = new Uint8Array(a);
	return view.every((byte, i) => byte === b[i]);
}

/** `toJSON()` in the shape the backend takes. Null when the browser left out the keys. */
export function subscriptionBody(subscription: DeviceSubscription): PushSubscriptionBody | null {
	const json = subscription.toJSON();
	const p256dh = json.keys?.p256dh;
	const auth = json.keys?.auth;
	if (!json.endpoint || !p256dh || !auth) return null;
	return {
		endpoint: json.endpoint,
		expirationTime: json.expirationTime ?? null,
		keys: { p256dh, auth }
	};
}

const browserPlatform: PushPlatform = {
	supported: () =>
		typeof window !== 'undefined' &&
		'serviceWorker' in navigator &&
		'PushManager' in window &&
		'Notification' in window,
	ios: () =>
		typeof navigator !== 'undefined' && isIosDevice(navigator.userAgent, navigator.maxTouchPoints),
	standalone: () =>
		typeof window !== 'undefined' &&
		(window.matchMedia('(display-mode: standalone)').matches ||
			(navigator as Navigator & { standalone?: boolean }).standalone === true),
	permission: () => Notification.permission,
	requestPermission: () => Notification.requestPermission(),
	async pushManager() {
		// No worker in dev with the mocks off: there is nothing to receive a push.
		const registration = await navigator.serviceWorker.getRegistration('/');
		if (!registration) return null;
		const ready = await navigator.serviceWorker.ready;
		return ready.pushManager;
	}
};

const appCalls: DevicePushApi = {
	config: () => appGetConfig(),
	register: (subscription) => appRegister(subscription),
	remove: (endpoint) => appRemove(endpoint)
};

const pushIsOff = (error: unknown) =>
	isAppError(error) && error.status === 409 && error.code === 'push_off';

/**
 * Web push on this device (frontend#340, backend ADR 0075). The browser holds the choice: the
 * setting is on while the browser allows notifications and has a subscription. The app keeps
 * nothing of its own.
 *
 * - `check()` reads where it stands. The layout calls it once the player is signed in, and
 *   it registers the subscription again when the setting is on, so the backend keeps it.
 * - `turnOn()` asks the browser for permission (only here, from the switch), subscribes with the
 *   backend's key, and registers the subscription.
 * - `turnOff()` unsubscribes, then asks the backend to remove it.
 * - `forget()` unsubscribes on a sign out or an account switch, so another account on this
 *   device never gets this account's notices. The backend removes it on a sign out itself.
 *
 * The backend decides who gets which notice (hard rule 6): the app only says which device.
 */
export class DevicePush {
	status = $state<DevicePushStatus>('checking');
	/** The switch is on its way. */
	busy = $state(false);
	error = $state<DevicePushError | null>(null);

	#platform: PushPlatform;
	#calls: DevicePushApi;
	#config: PushConfig | null = null;
	/** One step at a time, so a sign out never races a turn on. */
	#queue: Promise<void> = Promise.resolve();

	constructor(platform: PushPlatform = browserPlatform, calls: DevicePushApi = appCalls) {
		this.#platform = platform;
		this.#calls = calls;
	}

	#then(step: () => Promise<void>): Promise<void> {
		const next = this.#queue.then(step, step);
		this.#queue = next.catch(() => {});
		return next;
	}

	async #manager(): Promise<DevicePushManager | null> {
		try {
			return await this.#platform.pushManager();
		} catch {
			return null;
		}
	}

	async #readConfig(): Promise<PushConfig | null> {
		try {
			this.#config = await this.#calls.config();
		} catch {
			// Unknown: the choice stays, and turning it on reads it again.
		}
		return this.#config;
	}

	/** Read where push stands, and register the subscription again when it is on. Never throws. */
	check(): Promise<void> {
		return this.#then(async () => {
			const platform = this.#platform;
			if (!platform.supported()) {
				this.status = deviceStatus({
					supported: false,
					ios: platform.ios(),
					standalone: platform.standalone(),
					config: null,
					permission: 'default',
					subscribed: false
				});
				return;
			}
			const manager = await this.#manager();
			if (!manager) {
				this.status = 'hidden';
				return;
			}
			const [config, subscription] = await Promise.all([
				this.#readConfig(),
				manager.getSubscription().catch(() => null)
			]);
			this.status = deviceStatus({
				supported: true,
				ios: platform.ios(),
				standalone: platform.standalone(),
				config,
				permission: platform.permission(),
				subscribed: subscription !== null
			});
			if (this.status !== 'on' || !subscription) return;
			const body = subscriptionBody(subscription);
			if (!body) return;
			try {
				await this.#calls.register(body);
			} catch (error) {
				if (pushIsOff(error)) this.status = 'unavailable';
				// Anything else: the next app open tries again.
			}
		});
	}

	/**
	 * Turn it on, from the switch. The permission request comes first, while the tap still counts
	 * as the player's own, which some browsers require.
	 */
	turnOn(): Promise<void> {
		if (this.busy) return Promise.resolve();
		this.busy = true;
		this.error = null;
		const asked = this.#platform.requestPermission().catch(() => 'default' as const);
		return this.#then(async () => {
			let subscription: DeviceSubscription | null = null;
			try {
				const permission = await asked;
				if (permission === 'denied') {
					this.status = 'blocked';
					return;
				}
				// Closed without an answer: nothing changes.
				if (permission !== 'granted') return;

				const config = this.#config?.publicKey ? this.#config : await this.#readConfig();
				if (config && !config.enabled) {
					this.status = 'unavailable';
					return;
				}
				const manager = await this.#manager();
				if (!config?.publicKey || !manager) throw new Error('No push key or no worker');
				const key = keyBytes(config.publicKey);

				subscription = await manager.getSubscription();
				if (subscription && !sameKey(subscription.options.applicationServerKey, key)) {
					// Made with another key: the backend could not send to it.
					await subscription.unsubscribe();
					subscription = null;
				}
				subscription ??= await manager.subscribe({
					userVisibleOnly: true,
					applicationServerKey: key
				});
				const body = subscriptionBody(subscription);
				if (!body) throw new Error('The subscription has no keys');
				await this.#calls.register(body);
				this.status = 'on';
			} catch (error) {
				// Not registered: undo the subscription, so the browser and the backend agree.
				await subscription?.unsubscribe().catch(() => false);
				if (pushIsOff(error)) {
					this.status = 'unavailable';
				} else {
					this.status = 'off';
					this.error = 'turn-on';
				}
			} finally {
				this.busy = false;
			}
		});
	}

	/** Turn it off, from the switch. The browser unsubscribes first, so no notice comes after. */
	turnOff(): Promise<void> {
		if (this.busy) return Promise.resolve();
		this.busy = true;
		this.error = null;
		return this.#then(async () => {
			try {
				const manager = await this.#manager();
				const subscription = await manager?.getSubscription();
				if (subscription) {
					const { endpoint } = subscription;
					await subscription.unsubscribe();
					// The endpoint is dead once unsubscribed, so a failed removal does no harm: the
					// backend drops it when its push service refuses it.
					await this.#calls.remove(endpoint).catch(() => {});
				}
				this.status = 'off';
			} catch {
				this.error = 'turn-off';
			} finally {
				this.busy = false;
			}
		});
	}

	/** Unsubscribe this device, on a sign out or an account switch. Never throws. */
	forget(): Promise<void> {
		return this.#then(async () => {
			if (this.#platform.supported()) {
				const manager = await this.#manager();
				const subscription = await manager?.getSubscription().catch(() => null);
				await subscription?.unsubscribe().catch(() => false);
			}
			this.#config = null;
			this.status = 'checking';
			this.error = null;
		});
	}
}

/** The app-wide one. */
export const devicePush = new DevicePush();
