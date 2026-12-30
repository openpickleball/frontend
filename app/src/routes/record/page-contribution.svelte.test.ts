/** The record page says how many of OPEN's matches the player has played in (frontend#913). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { buildCode, type Match, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
import { myCode } from '#lib/features/players/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';
import { Toaster } from '#lib/ui/sonner/index.js';
import { allGone } from '#lib/ui/sonner/testing.js';
import { captured } from './record-capture-stub.test.svelte';
import Page from './+page.svelte';

const { read } = vi.hoisted(() => ({
	read: vi.fn<(code: string) => Promise<string | null>>()
}));

vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/record'), state: {} }
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('#lib/features/record-match/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/record-match/index.js')>()),
	readContribution: read,
	RecordMatchForm: (await import('./record-capture-stub.test.svelte')).default
}));
vi.mock('#lib/features/simple-view/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/simple-view/index.js')>()),
	SimpleRecord: (await import('./record-capture-stub.test.svelte')).default
}));
vi.mock('#lib/features/players/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/players/index.js')>()),
	OwnCodeGate: (await import('./gate-stub.test.svelte')).default
}));

const MINE = buildCode('player', '4RWN8TQ') as PlayerCode;
const OTHER = buildCode('player', '9HJD3XK') as PlayerCode;
const RECORDED = buildCode('match', 'REC1111AAAA') as MatchCode;
const result = { match: { code: RECORDED } as unknown as Match };
const LINE = "Not counting this one, you've played in 12 of the 3,430+ matches improving OPEN.";
const THANKS = 'Match submitted. Thanks for helping build OPEN.';

type Props = {
	contribution?: string | null;
	onrecorded: (sent: typeof result) => Promise<void>;
	onqueued: () => Promise<void>;
	onsame: (code: MatchCode) => Promise<void>;
};
const props = () => captured.props as unknown as Props;

const shown = () => [...document.querySelectorAll<HTMLElement>('[data-sonner-toast]')];
const part = (el: HTMLElement, name: string) =>
	el.querySelector(`[data-${name}]`)?.textContent?.trim() ?? null;
/** Each toast's title and description. */
const toasts = () => shown().map((el) => [part(el, 'title'), part(el, 'description')]);

async function open() {
	render(Toaster);
	render(Page);
	await vi.waitFor(() => expect(captured.props).not.toBeNull());
}
/** The page has used every answer that has landed. */
const settled = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
	myCode.code = MINE;
	read.mockResolvedValue(LINE);
});
afterEach(async () => {
	toast.dismiss();
	await allGone();
	await cleanup();
	captured.props = null;
	simpleView.chosen = false;
	myCode.reset();
	read.mockReset();
});

describe('the line about matches contributed', () => {
	it('comes under the thanks for a match that was sent, from one read', async () => {
		await open();
		await settled();
		await props().onrecorded(result);
		await vi.waitFor(() => expect(toasts()).toEqual([[THANKS, LINE]]));
		expect(read.mock.calls).toEqual([[MINE]]);
	});

	it('is left out when there is nothing to say', async () => {
		read.mockResolvedValue(null);
		await open();
		await settled();
		await props().onrecorded(result);
		await vi.waitFor(() => expect(toasts()).toEqual([[THANKS, null]]));
	});

	it('never comes later when the read is still out as the match is sent', async () => {
		const late = Promise.withResolvers<string | null>();
		read.mockReturnValue(late.promise);
		await open();
		await props().onrecorded(result);
		await vi.waitFor(() => expect(toasts()).toEqual([[THANKS, null]]));
		late.resolve(LINE);
		await settled();
		expect(toasts()).toEqual([[THANKS, null]]);
	});

	it('never shows for another player, also when the first read lands last', async () => {
		const first = Promise.withResolvers<string | null>();
		read.mockImplementation((code) => (code === MINE ? first.promise : Promise.resolve(null)));
		await open();
		await vi.waitFor(() => expect(read).toHaveBeenCalledWith(MINE));
		myCode.code = OTHER;
		await vi.waitFor(() => expect(read).toHaveBeenCalledWith(OTHER));
		first.resolve(LINE);
		await settled();
		await props().onrecorded(result);
		await vi.waitFor(() => expect(toasts()).toEqual([[THANKS, null]]));
	});

	it('goes at once when the player changes', async () => {
		await open();
		await settled();
		read.mockReturnValue(new Promise(() => {}));
		myCode.code = OTHER;
		await props().onrecorded(result);
		await vi.waitFor(() => expect(toasts()).toEqual([[THANKS, null]]));
	});

	it('does not come with a match saved on the device', async () => {
		await open();
		await settled();
		await props().onqueued();
		await vi.waitFor(() =>
			expect(toasts()).toEqual([
				[
					"No connection. Match saved on this device, and we'll send it when you're back online.",
					null
				]
			])
		);
	});

	it('does not come with the match already on OPEN', async () => {
		await open();
		await settled();
		await props().onsame(RECORDED);
		// A toast shows in the order it was asked for, so one from onsame would be here before this.
		toast('Made-up marker');
		await vi.waitFor(() => expect(toasts()).toEqual([['Made-up marker', null]]));
	});

	it("goes to Simple view's form, from the same one read", async () => {
		simpleView.chosen = true;
		await open();
		await vi.waitFor(() => expect(props().contribution).toBe(LINE));
		expect(read.mock.calls).toEqual([[MINE]]);
	});
});
