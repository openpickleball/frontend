/**
 * Starts the service worker for the mock modes. Import this module only when the mode
 * is not `off` (see `hooks.client.ts`), so the worker never registers otherwise.
 *
 * `window.__openMock` helps with manual testing and e2e: `mail()` lists the messages the
 * backend would have emailed (with their keys, invites to an organizer or a club included), and `reset()`
 * returns to the seed data.
 * `turnOnTwoFactor(email)`, `removeMembership(email, organizer)` and `removeClubAdmin(email, club)`
 * change an account as if it had enrolled earlier, or an admin had taken it out of an organizer or
 * a club. `ageSteps()` makes the
 * session's last sign-in and two-factor steps too old for a results upload, which then asks for
 * a code first. `moveAgreementVersion(agreement)` publishes a new version of the Terms of Service
 * (`terms_of_service`) or the Privacy Policy (`privacy_policy`), so every account is held until it
 * accepts it. `confirmReport(code)` confirms a pending match as an organizer or an app that sends
 * the same result does, and tells its players. `failNext(method, path, status)` answers the next
 * such call with that status, once, because the worker answers before Playwright's `page.route`
 * could. Kept in memory only. `answerProvider(answer)` does what a sign-in with a provider does to the
 * session, because the mocks can't answer its page load. `edit(change)` gives the live state to `change` and saves it. Don't
 * edit the copy in sessionStorage: the mocks save their own over it after every answer.
 */
import { HttpResponse, http } from 'msw';
import { setupWorker } from 'msw/browser';
import { createHandlers, createMissingHandlers } from './handlers';
import type { MockMode } from './mode';
import type { AgreementName } from './fixtures';
import { answerProvider, type ProviderAnswer } from './providers';
import { mockStore, type MockState } from './store';

/** Bump the suffix when the shape of the mock state changes. */
const STORAGE_KEY = 'open-mock-state-v5';

declare global {
	interface Window {
		__openMock?: {
			mail: () => typeof mockStore.state.outbox;
			reset: () => void;
			turnOnTwoFactor: (email: string) => void;
			removeMembership: (email: string, organizer: string) => void;
			removeClubAdmin: (email: string, club: string) => void;
			ageSteps: () => void;
			moveAgreementVersion: (agreement: AgreementName) => void;
			confirmReport: (code: string) => void;
			failNext: (method: string, path: string, status: number) => void;
			answerProvider: (answer: ProviderAnswer, process?: 'login' | 'connect') => string | null;
			edit: (change: (state: MockState) => void) => void;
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

/** Calls to fail once, in order: `failNext` adds one, the first matching call takes it. */
const failures: { method: string; path: string; status: number }[] = [];

const failOnce = http.all(/\/(api|_allauth)\//, ({ request }) => {
	const path = new URL(request.url).pathname;
	const at = failures.findIndex((f) => f.method === request.method && f.path === path);
	if (at === -1) return undefined;
	const [failure] = failures.splice(at, 1);
	return HttpResponse.json(
		{ code: 'server_error', message: 'Something went wrong.', errors: [] },
		{ status: failure.status }
	);
});

export async function startMocks(
	mode: Exclude<MockMode, 'off'>,
	options: { workerUrl?: string } = {}
): Promise<void> {
	load();
	const worker = setupWorker(
		offline,
		failOnce,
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
		removeClubAdmin: (email, club) => {
			mockStore.removeClubAdmin(email, club);
			save();
		},
		ageSteps: () => {
			mockStore.ageSteps();
			save();
		},
		moveAgreementVersion: (agreement) => {
			mockStore.moveAgreementVersion(agreement);
			save();
		},
		confirmReport: (code) => {
			mockStore.confirmReport(code);
			save();
		},
		failNext: (method, path, status) => {
			failures.push({ method: method.toUpperCase(), path, status });
		},
		answerProvider: (answer, process) => {
			const error = answerProvider(mockStore, answer, process);
			save();
			return error;
		},
		edit: (change) => {
			change(mockStore.state);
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
