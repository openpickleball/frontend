/**
 * The focus helper owns every listener and timer it adds. Tearing the notice down removes them all,
 * and a hold that starts again after the hold ended stacks no handlers.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { AgreementsStore } from '../agreements.svelte.js';
import AgreementsNotice from './agreements-notice.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('../services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => vi.restoreAllMocks());

/** Counts the notice's document listeners that are still live: added minus aborted. */
function trackDocumentListeners() {
	const live = new Set<string>();
	const add = document.addEventListener.bind(document);
	vi.spyOn(document, 'addEventListener').mockImplementation(
		(type: string, listener: unknown, options?: unknown) => {
			const signal = (options as AddEventListenerOptions | undefined)?.signal;
			// Only the notice's own listeners carry an abort signal.
			if (signal) {
				const key = `${type}:${Math.random()}`;
				live.add(key);
				signal.addEventListener('abort', () => live.delete(key));
			}
			add(type, listener as EventListener, options as AddEventListenerOptions);
		}
	);
	return live;
}

describe('AgreementsNotice focus cleanup', () => {
	it('removes its listeners and timers when it unmounts', async () => {
		const live = trackDocumentListeners();
		const store = new AgreementsStore();
		const screen = await render(AgreementsNotice, { store, focusOnHold: true });
		store.status = 'held';
		store.pending = ['privacy_policy'];
		flushSync();
		const heading = screen.getByRole('heading', { name: 'We updated our Privacy Policy' });
		await expect.element(heading).toHaveFocus();
		expect(live.size).toBeGreaterThan(0);

		await screen.unmount();
		expect(live.size).toBe(0);
	});

	it('stacks no listeners when a second hold starts', async () => {
		const live = trackDocumentListeners();
		const store = new AgreementsStore();
		const screen = await render(AgreementsNotice, { store, focusOnHold: true });
		store.status = 'held';
		store.pending = ['privacy_policy'];
		flushSync();
		await expect
			.element(screen.getByRole('heading', { name: 'We updated our Privacy Policy' }))
			.toHaveFocus();
		const first = live.size;

		store.status = 'clear';
		flushSync();
		await wait(20);
		expect(live.size).toBe(0);
		store.status = 'held';
		flushSync();
		await wait(20);
		expect(live.size).toBe(first);
	});
});
