import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import {
	DevicePush,
	deviceStatus,
	isIosDevice,
	keyBytes,
	subscriptionBody,
	type DeviceFacts,
	type DevicePushApi,
	type DevicePushManager,
	type DeviceSubscription,
	type PushPlatform
} from './device-push.svelte.js';

// A made-up key: 65 bytes, a P-256 point's length. No server has it.
const KEY_BYTES = Uint8Array.from({ length: 65 }, (_, i) => (i * 7 + 4) % 256);
const KEY = btoa(String.fromCharCode(...KEY_BYTES))
	.replace(/\+/g, '-')
	.replace(/\//g, '_')
	.replace(/=+$/, '');
const ENDPOINT = 'https://push.example.test/made-up-endpoint';

function fakeSubscription(key: Uint8Array = KEY_BYTES): DeviceSubscription {
	return {
		endpoint: ENDPOINT,
		options: { applicationServerKey: key.slice().buffer },
		toJSON: () => ({
			endpoint: ENDPOINT,
			keys: { p256dh: 'made-up-p256dh', auth: 'made-up-auth' }
		}),
		unsubscribe: vi.fn(async () => true)
	};
}

function setup({
	supported = true,
	ios = false,
	standalone = false,
	permission = 'default' as NotificationPermission,
	answer = 'granted' as NotificationPermission,
	existing = null as DeviceSubscription | null,
	manager = true,
	calls = {} as Partial<DevicePushApi>
} = {}) {
	let current = existing;
	let granted = permission;
	const made = fakeSubscription();
	const pushManager: DevicePushManager = {
		getSubscription: vi.fn(async () => current),
		subscribe: vi.fn(async () => {
			current = made;
			return made;
		})
	};
	const platform: PushPlatform = {
		supported: () => supported,
		ios: () => ios,
		standalone: () => standalone,
		permission: () => granted,
		requestPermission: vi.fn(async () => {
			granted = answer;
			return answer;
		}),
		pushManager: async () => (manager ? pushManager : null)
	};
	const api: DevicePushApi = {
		config: vi.fn(async () => ({ enabled: true, publicKey: KEY })),
		register: vi.fn(async () => {}),
		remove: vi.fn(async () => {}),
		...calls
	};
	return { push: new DevicePush(platform, api), platform, pushManager, api, made };
}

const pushOff = () =>
	new AppError({ kind: 'conflict', status: 409, code: 'push_off', fields: {}, message: 'off' });

describe('deviceStatus', () => {
	const facts = (over: Partial<DeviceFacts>): DeviceFacts => ({
		supported: true,
		ios: false,
		standalone: false,
		config: { enabled: true, publicKey: KEY },
		permission: 'default',
		subscribed: false,
		...over
	});

	it('hides the choice without web push, and asks for the Home Screen on iOS', () => {
		expect(deviceStatus(facts({ supported: false }))).toBe('hidden');
		expect(deviceStatus(facts({ supported: false, ios: true }))).toBe('ios-install');
		expect(deviceStatus(facts({ supported: false, ios: true, standalone: true }))).toBe('hidden');
	});

	it('follows the backend, then the browser', () => {
		expect(deviceStatus(facts({ config: { enabled: false, publicKey: null } }))).toBe(
			'unavailable'
		);
		expect(deviceStatus(facts({ permission: 'denied' }))).toBe('blocked');
		expect(deviceStatus(facts({ permission: 'granted' }))).toBe('off');
		expect(deviceStatus(facts({ permission: 'default', subscribed: true }))).toBe('off');
		expect(deviceStatus(facts({ permission: 'granted', subscribed: true }))).toBe('on');
		expect(deviceStatus(facts({ config: null, permission: 'granted', subscribed: true }))).toBe(
			'on'
		);
	});
});

describe('helpers', () => {
	it('tells iPhone and iPadOS apart from a Mac', () => {
		expect(isIosDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true);
		expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
		expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
		expect(isIosDevice('Mozilla/5.0 (Linux; Android 15; Pixel 7)', 5)).toBe(false);
	});

	it('turns the urlsafe key into its bytes', () => {
		expect([...keyBytes(KEY)]).toEqual([...KEY_BYTES]);
	});

	it('sends the subscription in the shape the backend takes', () => {
		expect(subscriptionBody(fakeSubscription())).toEqual({
			endpoint: ENDPOINT,
			expirationTime: null,
			keys: { p256dh: 'made-up-p256dh', auth: 'made-up-auth' }
		});
		const bare = { ...fakeSubscription(), toJSON: () => ({ endpoint: ENDPOINT }) };
		expect(subscriptionBody(bare)).toBeNull();
	});
});

describe('DevicePush.check', () => {
	it('is off with no subscription, and asks for no permission', async () => {
		const { push, platform, api } = setup();
		await push.check();
		expect(push.status).toBe('off');
		expect(platform.requestPermission).not.toHaveBeenCalled();
		expect(api.register).not.toHaveBeenCalled();
	});

	it('registers the subscription again when it is on', async () => {
		const { push, api } = setup({ permission: 'granted', existing: fakeSubscription() });
		await push.check();
		expect(push.status).toBe('on');
		expect(api.register).toHaveBeenCalledWith(expect.objectContaining({ endpoint: ENDPOINT }));
	});

	it('is unavailable while the backend says push is off', async () => {
		const { push } = setup({
			calls: { config: vi.fn(async () => ({ enabled: false, publicKey: null })) }
		});
		await push.check();
		expect(push.status).toBe('unavailable');
	});

	it('is unavailable when registering again gets push_off', async () => {
		const { push } = setup({
			permission: 'granted',
			existing: fakeSubscription(),
			calls: { register: vi.fn(async () => Promise.reject(pushOff())) }
		});
		await push.check();
		expect(push.status).toBe('unavailable');
	});

	it('is hidden without push, or with no worker, and on iOS asks for the Home Screen', async () => {
		const none = setup({ supported: false });
		await none.push.check();
		expect(none.push.status).toBe('hidden');
		const noWorker = setup({ manager: false });
		await noWorker.push.check();
		expect(noWorker.push.status).toBe('hidden');
		const ios = setup({ supported: false, ios: true });
		await ios.push.check();
		expect(ios.push.status).toBe('ios-install');
	});

	it('is blocked when the browser blocks notifications', async () => {
		const { push } = setup({ permission: 'denied' });
		await push.check();
		expect(push.status).toBe('blocked');
	});
});

describe('DevicePush.turnOn', () => {
	it('asks, subscribes with the key and registers', async () => {
		const { push, platform, pushManager, api } = setup();
		await push.check();
		await push.turnOn();
		expect(platform.requestPermission).toHaveBeenCalledOnce();
		expect(pushManager.subscribe).toHaveBeenCalledWith({
			userVisibleOnly: true,
			applicationServerKey: keyBytes(KEY)
		});
		expect(api.register).toHaveBeenCalledOnce();
		expect(push.status).toBe('on');
		expect(push.busy).toBe(false);
	});

	it('asks for permission before anything else is awaited', () => {
		const { push, platform } = setup();
		void push.turnOn();
		expect(platform.requestPermission).toHaveBeenCalledOnce();
	});

	it('is blocked when the player says no, and unchanged when they close the prompt', async () => {
		const denied = setup({ answer: 'denied' });
		await denied.push.check();
		await denied.push.turnOn();
		expect(denied.push.status).toBe('blocked');
		expect(denied.pushManager.subscribe).not.toHaveBeenCalled();

		const closed = setup({ answer: 'default' });
		await closed.push.check();
		await closed.push.turnOn();
		expect(closed.push.status).toBe('off');
		expect(closed.push.error).toBeNull();
	});

	it('replaces a subscription made with another key', async () => {
		const old = fakeSubscription(new Uint8Array(65));
		const { push, pushManager } = setup({ existing: old });
		await push.check();
		await push.turnOn();
		expect(old.unsubscribe).toHaveBeenCalled();
		expect(pushManager.subscribe).toHaveBeenCalled();
		expect(push.status).toBe('on');
	});

	it('undoes the subscription and says so when registering fails', async () => {
		const { push, made } = setup({
			calls: { register: vi.fn(async () => Promise.reject(new Error('down'))) }
		});
		await push.check();
		await push.turnOn();
		expect(made.unsubscribe).toHaveBeenCalled();
		expect(push.status).toBe('off');
		expect(push.error).toBe('turn-on');
	});

	it('is unavailable when registering gets push_off', async () => {
		const { push } = setup({ calls: { register: vi.fn(async () => Promise.reject(pushOff())) } });
		await push.check();
		await push.turnOn();
		expect(push.status).toBe('unavailable');
		expect(push.error).toBeNull();
	});

	it('reads the config again when the first read failed', async () => {
		const config = vi
			.fn<DevicePushApi['config']>()
			.mockRejectedValueOnce(new Error('down'))
			.mockResolvedValue({ enabled: true, publicKey: KEY });
		const { push } = setup({ calls: { config } });
		await push.check();
		expect(push.status).toBe('off');
		await push.turnOn();
		expect(config).toHaveBeenCalledTimes(2);
		expect(push.status).toBe('on');
	});
});

describe('DevicePush.turnOff and forget', () => {
	it('unsubscribes, then removes it from the backend', async () => {
		const existing = fakeSubscription();
		const { push, api } = setup({ permission: 'granted', existing });
		await push.check();
		await push.turnOff();
		expect(existing.unsubscribe).toHaveBeenCalled();
		expect(api.remove).toHaveBeenCalledWith(ENDPOINT);
		expect(push.status).toBe('off');
	});

	it('stays off when the backend removal fails, since the browser already unsubscribed', async () => {
		const { push } = setup({
			permission: 'granted',
			existing: fakeSubscription(),
			calls: { remove: vi.fn(async () => Promise.reject(new Error('down'))) }
		});
		await push.check();
		await push.turnOff();
		expect(push.status).toBe('off');
		expect(push.error).toBeNull();
	});

	it('forget unsubscribes without calling the backend, and starts over', async () => {
		const existing = fakeSubscription();
		const { push, api } = setup({ permission: 'granted', existing });
		await push.check();
		await push.forget();
		expect(existing.unsubscribe).toHaveBeenCalled();
		expect(api.remove).not.toHaveBeenCalled();
		expect(push.status).toBe('checking');
	});
});
