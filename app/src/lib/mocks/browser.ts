/**
 * Starts the service worker for the mock modes. Import this module only when the mode
 * is not `off` (see `hooks.client.ts`), so the worker never registers otherwise.
 *
 * `window.__openMock` helps with manual testing and e2e: `mail()` lists the messages the
 * backend would have emailed (with their keys), and `reset()` returns to the seed data.
 * `turnOnTwoFactor(email)` and `removeMembership(email, organizer)` change an account as if it
 * had enrolled earlier, or an admin had taken it out of an organizer. `ageSteps()` makes the
 * session's last sign-in and two-factor steps too old for a results upload, which then asks for
 * a code first.
 */
import { HttpResponse, http } from 'msw';
import { setupWorker } from 'msw/browser';
import { createHandlers, createMissingHandlers } from './handlers';
import type { MockMode } from './mode';
import { mockStore } from './store';

/** Bump the suffix when the shape of the mock state changes. */
const STORAGE_KEY = 'open-mock-state-v4';

declare global {
	interface Window {
		__openMock?: {
			mail: () => typeof mockStore.state.outbox;
			reset: () => void;
			turnOnTwoFactor: (email: string) => void;
			removeMembership: (email: string, organizer: string) => void;
			ageSteps: () => void;
			holdAgreements: (which: 'both' | 'terms' | 'privacy' | 'none', acceptFails?: boolean) => void;
		};
	}
}

function load(): void {
	try {
		const saved = sessionStorage.getItem(STORAGE_KEY);
		// A snapshot that does not match this version of the mocks is dropped.
		if (saved && !mockStore.restore(saved)) sessionStorage.removeItem(STORAGE_KEY);
	} catch {
		// No storage: start from the seed.
	}
}

function save(): void {
	try {
		sessionStorage.setItem(STORAGE_KEY, mockStore.snapshot());
	} catch {
		// Not worth failing a request over.
	}
}

/**
 * The mocks answer from the page, so a browser that is offline would still get answers. When the
 * browser says it is offline (for example Playwright's `context.setOffline(true)`), every API call
 * fails as a lost connection does, so the offline queue can be tried with the mocks.
 */
const offline = http.all(/\/(api|_allauth)\//, () =>
	navigator.onLine ? undefined : HttpResponse.error()
);

export async function startMocks(
	mode: Exclude<MockMode, 'off'>,
	options: { workerUrl?: string } = {}
): Promise<void> {
	load();
	const worker = setupWorker(
		offline,
		...(mode === 'all' ? createHandlers(mockStore) : createMissingHandlers())
	);
	worker.events.on('response:mocked', save);
	window.__openMock = {
		mail: () => mockStore.state.outbox,
		reset: () => {
			mockStore.reset();
			save();
		},
		turnOnTwoFactor: (email) => {
			mockStore.turnOnTwoFactor(email);
			save();
		},
		removeMembership: (email, organizer) => {
			mockStore.removeMembership(email, organizer);
			save();
		},
		holdAgreements: (which, acceptFails) => {
			mockStore.holdAgreements(
				which === 'both' || which === 'terms',
				which === 'both' || which === 'privacy',
				acceptFails
			);
			save();
		},
		ageSteps: () => {
			mockStore.ageSteps();
			save();
		}
	};
	await worker.start({
		serviceWorker: { url: options.workerUrl ?? '/mockServiceWorker.js' },
		// Pages and fonts pass through. In `all` mode a missed API call is a gap worth a warning;
		// in `missing` mode API calls go to the real backend on purpose.
		onUnhandledFrame({ frame, defaults }) {
			const { request } = frame.data as { request?: Request };
			if (mode !== 'all' || !request) return;
			if (/^\/(api|_allauth)\//.test(new URL(request.url).pathname)) defaults.warn();
		}
	});
	console.info(`[open mock] API mocks on (${mode}). window.__openMock.mail() lists sent mail.`);
}
