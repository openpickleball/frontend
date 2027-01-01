import type { ClientInit } from '@sveltejs/kit/hooks';
import { PUBLIC_API_MOCK } from '$app/env/public';
import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';
import { dev } from '$app/env';
import { toast } from 'svelte-sonner';
// Not through the feature's index, which would load every sign-in form before the app starts.
import { hideAddress } from './lib/features/auth/referrer.js';
import { watchEarlyBack } from './lib/early-back.js';
import { isFramed, showFramed } from './lib/framed.js';
import { registerServiceWorker, shouldRegister } from './pwa/register';
import { rememberDismissed, watchInstall, type InstallOffer } from './pwa/install';

/**
 * Runs once in the browser, before the app makes requests. `PUBLIC_API_MOCK` is
 * `off` (default), `missing` or `all` (see `src/lib/mocks/`). The mock module and its
 * service worker load only when it is not `off`.
 *
 * `__API_MOCKS__` is `false` in an `off` build (see `vite.config.ts`). The check is then
 * constant, so the build drops the mock import below and ships no mock code.
 *
 * A failed worker start must not stop the app from starting: it is logged instead.
 */
export const init: ClientInit = async () => {
	// No document means no page, and so no address to hide, as in this file's tests.
	const inPage = typeof document !== 'undefined';
	if (inPage && isFramed(window)) {
		showFramed(document);
		// Never finishes, so SvelteKit never opens a page in the frame (see `framed.ts`).
		return new Promise<void>(() => {});
	}
	if (inPage) hideAddress(window.location, document);
	await startWorkers();
	// Last: a Back before this already works (see `early-back.ts`).
	if (inPage) watchEarlyBack();
};

/** The app shell worker, or the API mocks with their own. */
async function startWorkers() {
	if (!__API_MOCKS__ || PUBLIC_API_MOCK === 'off') {
		// The app shell worker. Never in the mock modes (MSW owns the worker there) or in dev.
		// Not awaited: the app must not wait for it.
		if (shouldRegister({ dev, supported: 'serviceWorker' in navigator })) {
			registerServiceWorker(offerUpdate).catch((error) => {
				console.error('The app shell worker did not start. The app still works online.', error);
			});
			watchInstall(installContext(), offerInstall, () => toast.dismiss(INSTALL_TOAST));
		}
		return;
	}
	try {
		const { startMocks } = await import('./lib/mocks/browser');
		// Not in static/: vite.config.ts serves the worker in dev and adds it to mock builds.
		const workerUrl = asset('mockServiceWorker.js' as AssetPath);
		await startMocks(PUBLIC_API_MOCK, { workerUrl });
	} catch (error) {
		console.error(
			`PUBLIC_API_MOCK=${PUBLIC_API_MOCK} is set, but the API mocks did not start. ` +
				'API calls will go to the network. Set PUBLIC_API_MOCK=off, or check that ' +
				'the browser allows service workers.',
			error
		);
	}
}

/** The "Update available" toast. It stays until the player acts on it. */
function offerUpdate(apply: () => void) {
	toast('Update available', {
		description: 'Reload to get the latest version.',
		id: 'update-available',
		duration: Infinity,
		action: { label: 'Reload', onClick: apply }
	});
}

const INSTALL_TOAST = 'install-app';

function installContext() {
	let storage: Storage | null = null;
	try {
		storage = localStorage;
	} catch {
		// Blocked storage: the offer still shows, and a dismissal is not saved.
	}
	return { window, navigator, storage, now: () => Date.now() };
}

/** The "Install the OPEN app" toast, on a phone where the app is not installed (frontend#579). */
function offerInstall(offer: InstallOffer) {
	const context = installContext();
	const dismiss = () => rememberDismissed(context);
	toast('Install the OPEN app', {
		description:
			offer.kind === 'ios'
				? 'In the browser menu, tap Share, then Add to Home Screen.'
				: 'Open it from your home screen, like any other app.',
		id: INSTALL_TOAST,
		duration: Infinity,
		action:
			offer.kind === 'ios'
				? { label: 'Got it', onClick: dismiss }
				: {
						label: 'Install',
						onClick: () => {
							// Shown once per offer: a player who says no is not asked again for 30 days.
							void offer.install().finally(dismiss);
						}
					},
		cancel: offer.kind === 'ios' ? undefined : { label: 'Not now', onClick: dismiss },
		onDismiss: dismiss
	});
}
