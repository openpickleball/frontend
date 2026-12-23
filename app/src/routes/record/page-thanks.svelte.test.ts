/** Once OPEN's pilot is open, the record page thanks a player whose match was sent (frontend#912). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { goto } from '$app/navigation';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { Toaster } from '#lib/ui/sonner/index.js';
import { captured } from './record-capture-stub.test.svelte';
import Page from './+page.svelte';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));
vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/record'), state: {} }
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('#lib/features/record-match/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/record-match/index.js')>()),
	RecordMatchForm: (await import('./record-capture-stub.test.svelte')).default
}));
vi.mock('#lib/features/players/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/players/index.js')>()),
	OwnCodeGate: (await import('./gate-stub.test.svelte')).default
}));

const RECORDED = buildCode('match', 'REC1111AAAA') as MatchCode;
type Callbacks = {
	onrecorded: (result: { match: Match }) => Promise<void>;
	onqueued: () => Promise<void>;
	onsame: (code: MatchCode) => Promise<void>;
};

const toasts = () =>
	[...document.querySelectorAll('[data-sonner-toast]')].map((el) => el.textContent?.trim());

/** The page, with a stand-in for its form that hands over the form's callbacks. */
async function open() {
	render(Toaster);
	render(Page);
	await vi.waitFor(() => expect(captured.props).not.toBeNull());
	return captured.props as unknown as Callbacks;
}

afterEach(async () => {
	toast.dismiss();
	await vi.waitFor(() => expect(toasts()).toEqual([]));
	await cleanup();
	captured.props = null;
	vi.mocked(goto).mockClear();
});

describe('the record page with the pilot open', () => {
	it('says "Match submitted. Thanks for helping build OPEN." once a match is sent, and opens it', async () => {
		const form = await open();
		await form.onrecorded({ match: { code: RECORDED } as unknown as Match });
		await vi.waitFor(() =>
			expect(toasts()).toEqual(['Match submitted. Thanks for helping build OPEN.'])
		);
		expect(vi.mocked(goto).mock.calls).toEqual([[`/matches/${RECORDED}`]]);
	});

	it('only says that a match is saved when there is no connection', async () => {
		const form = await open();
		await form.onqueued();
		await vi.waitFor(() =>
			expect(toasts()).toEqual([
				"No connection. Match saved on this device, and we'll send it when you're back online."
			])
		);
	});

	it('says nothing for the match already on OPEN, and opens it', async () => {
		const form = await open();
		await form.onsame(RECORDED);
		// A toast shows in the order it was asked for, so one from onsame would be here before this.
		toast('Made-up marker');
		await vi.waitFor(() => expect(toasts()).toEqual(['Made-up marker']));
		expect(vi.mocked(goto).mock.calls).toEqual([[`/matches/${RECORDED}`]]);
	});
});
