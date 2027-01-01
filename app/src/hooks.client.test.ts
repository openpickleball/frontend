import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const startMocks = vi.fn();
const registerServiceWorker = vi.fn();
const shouldRegister = vi.fn();
const toast = Object.assign(vi.fn(), { dismiss: vi.fn() });
const watchInstall = vi.fn();
const rememberDismissed = vi.fn();

/** Load `init` fresh, with `PUBLIC_API_MOCK` and the dev flag set as given. */
async function loadInit(mock: string, dev = false) {
	vi.resetModules();
	vi.doMock('$app/env/public', () => ({ PUBLIC_API_MOCK: mock }));
	vi.doMock('$app/env', () => ({ dev }));
	vi.doMock('$app/paths', () => ({ asset: (path: string) => `/base${path}` }));
	vi.doMock('svelte-sonner', () => ({ toast }));
	vi.doMock('./lib/mocks/browser', () => ({ startMocks }));
	vi.doMock('./pwa/register', () => ({ registerServiceWorker, shouldRegister }));
	vi.doMock('./pwa/install', () => ({ watchInstall, rememberDismissed }));
	return (await import('./hooks.client')).init;
}

beforeEach(() => {
	vi.stubGlobal('navigator', { serviceWorker: {} });
	// The install offer reads these. watchInstall is mocked, so they are never called.
	vi.stubGlobal('window', {});
	vi.stubGlobal('localStorage', {});
	registerServiceWorker.mockResolvedValue(undefined);
	startMocks.mockResolvedValue(undefined);
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	startMocks.mockReset();
	registerServiceWorker.mockReset();
	shouldRegister.mockReset();
	toast.mockReset();
	toast.dismiss.mockReset();
	watchInstall.mockReset();
	rememberDismissed.mockReset();
});

describe('client init', () => {
	it('registers the app shell worker when the API mock is off', async () => {
		shouldRegister.mockReturnValue(true);
		const init = await loadInit('off');
		await init();

		expect(shouldRegister).toHaveBeenCalledWith({ dev: false, supported: true });
		expect(registerServiceWorker).toHaveBeenCalledOnce();
		expect(startMocks).not.toHaveBeenCalled();
	});

	it('does not register when the worker rules say no', async () => {
		shouldRegister.mockReturnValue(false);
		const init = await loadInit('off', true);
		await init();
		expect(registerServiceWorker).not.toHaveBeenCalled();
		expect(startMocks).not.toHaveBeenCalled();
	});

	it('does not wait for the worker, and logs when it fails to start', async () => {
		shouldRegister.mockReturnValue(true);
		const failure = new Error('no worker');
		registerServiceWorker.mockRejectedValue(failure);
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const init = await loadInit('off');
		await expect(init()).resolves.toBeUndefined();

		await vi.waitFor(() => expect(log).toHaveBeenCalledWith(expect.any(String), failure));
	});

	it('offers a reload when an update is ready, and reloads on the action', async () => {
		shouldRegister.mockReturnValue(true);
		const init = await loadInit('off');
		await init();
		const offerUpdate = registerServiceWorker.mock.calls[0][0] as (apply: () => void) => void;
		const apply = vi.fn();
		offerUpdate(apply);

		expect(toast).toHaveBeenCalledWith(
			'Update available',
			expect.objectContaining({ id: 'update-available', duration: Infinity })
		);
		toast.mock.calls[0][1].action.onClick();
		expect(apply).toHaveBeenCalledOnce();
	});

	it('offers to install with the browser dialog, and remembers when the player says not now', async () => {
		shouldRegister.mockReturnValue(true);
		const init = await loadInit('off');
		await init();
		expect(watchInstall).toHaveBeenCalledOnce();
		const [, offer, installed] = watchInstall.mock.calls[0] as [
			unknown,
			(offer: unknown) => void,
			() => void
		];
		const install = vi.fn(() => Promise.resolve());
		offer({ kind: 'prompt', install });

		const [title, options] = toast.mock.calls[0];
		expect(title).toBe('Install the OPEN app');
		expect(options).toMatchObject({ id: 'install-app', duration: Infinity });
		options.action.onClick();
		expect(install).toHaveBeenCalledOnce();
		await vi.waitFor(() => expect(rememberDismissed).toHaveBeenCalledOnce());
		options.cancel.onClick();
		expect(rememberDismissed).toHaveBeenCalledTimes(2);

		installed();
		expect(toast.dismiss).toHaveBeenCalledWith('install-app');
	});

	it('gives the iOS steps, and remembers when the toast is closed', async () => {
		shouldRegister.mockReturnValue(true);
		const init = await loadInit('off');
		await init();
		const offer = watchInstall.mock.calls[0][1] as (offer: unknown) => void;
		offer({ kind: 'ios' });

		const options = toast.mock.calls[0][1];
		expect(options.description).toBe('In the browser menu, tap Share, then Add to Home Screen.');
		expect(options.action.label).toBe('Got it');
		options.onDismiss();
		expect(rememberDismissed).toHaveBeenCalledOnce();
	});

	it('does not offer to install in dev or the mock modes', async () => {
		shouldRegister.mockReturnValue(false);
		const devInit = await loadInit('off', true);
		await devInit();
		const mockInit = await loadInit('all');
		await mockInit();
		expect(watchInstall).not.toHaveBeenCalled();
	});

	it.each(['missing', 'all'])('starts the mocks in %s mode, with no shell worker', async (mode) => {
		const init = await loadInit(mode);
		await init();

		expect(startMocks).toHaveBeenCalledWith(mode, { workerUrl: '/basemockServiceWorker.js' });
		expect(registerServiceWorker).not.toHaveBeenCalled();
	});

	it('starts nothing, and never finishes, in a frame', async () => {
		vi.stubGlobal('window', { self: 'this page', top: 'the page around it' });
		const replaceChildren = vi.fn();
		const element = () => ({ append: vi.fn() });
		vi.stubGlobal('document', { createElement: element, body: { replaceChildren } });
		shouldRegister.mockReturnValue(true);
		const init = await loadInit('off');
		const finished = vi.fn();
		void Promise.resolve(init()).then(finished, finished);
		await new Promise((resolve) => setTimeout(resolve));

		// SvelteKit waits for init before it opens a page, so the app never starts.
		expect(finished).not.toHaveBeenCalled();
		expect(registerServiceWorker).not.toHaveBeenCalled();
		expect(replaceChildren).toHaveBeenCalledOnce();
	});

	it('still starts the app, and says what to do, when the mocks fail to start', async () => {
		startMocks.mockRejectedValue(new Error('no service workers'));
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const init = await loadInit('all');
		await expect(init()).resolves.toBeUndefined();

		expect(log).toHaveBeenCalledWith(
			expect.stringContaining('PUBLIC_API_MOCK=all is set'),
			expect.any(Error)
		);
	});
});
