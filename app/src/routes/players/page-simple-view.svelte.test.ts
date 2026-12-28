/**
 * `/players` is Find a player in Simple view while it is on (frontend#762), and the standard
 * Players page otherwise. A Simple search keeps only `?q=` in the address, by replacing it, and the
 * standard page's code never writes the address in Simple view.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import { simpleView } from '#lib/features/simple-view/index.js';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	onNavigate: vi.fn(),
	snapshot: vi.fn()
}));
const where = vi.hoisted(() => ({
	url: new URL('http://localhost/players?format=singles&area=city')
}));
vi.mock('$app/state', () => ({ page: where }));
vi.mock('#lib/features/find-players/index.js', async (actual) => {
	const Stub = (await import('./search-stub.test.svelte')).default;
	// Each stand-in says which page it is, so the test can tell them apart. The getters keep the
	// props live, as a spread would not.
	type Props = { query?: string; onsearch?: (text: string) => void };
	const named = (kind: string) => (anchor: unknown, props: Props) =>
		Stub(anchor as never, {
			kind,
			get query() {
				return props.query;
			},
			get onsearch() {
				return props.onsearch;
			}
		});
	return {
		...(await actual<object>()),
		PlayersSearch: named('Standard'),
		SimpleFindPlayer: named('Simple')
	};
});
vi.mock('#lib/features/rankings/index.js', async (actual) => {
	const Stub = (await import('./search-stub.test.svelte')).default;
	return {
		...(await actual<object>()),
		RankingsPage: (anchor: unknown) => Stub(anchor as never, { kind: 'Rankings' })
	};
});

const { default: Page } = await import('./+page.svelte');

const data = (q = '', format = 'singles', area = 'city') => ({ q, format, area }) as never;

beforeEach(() => {
	vi.mocked(goto).mockClear();
	where.url = new URL('http://localhost/players?format=singles&area=city');
});
afterEach(() => {
	simpleView.chosen = false;
});

describe('/players in Simple view', () => {
	it('is Find a player, with the text from the address and no rankings', async () => {
		simpleView.chosen = true;
		await render(Page, { data: data('kit') } as never);
		await expect.element(page.getByText('Simple search for "kit"')).toBeVisible();
		expect(page.getByText(/Standard search|Rankings search/).elements()).toHaveLength(0);
		expect(page.getByRole('heading', { name: 'Players' }).elements()).toHaveLength(0);
		await vi.waitFor(() => expect(document.title).toBe('Find a player · OPEN Pickleball'));
	});

	it('writes nothing to the address until Search is pressed', async () => {
		simpleView.chosen = true;
		await render(Page, { data: data('') } as never);
		await expect.element(page.getByText('Simple search for ""')).toBeVisible();
		await new Promise((done) => setTimeout(done, 100));
		expect(goto).not.toHaveBeenCalled();
	});

	it('replaces the address with only the text on Search, dropping the ranking picks', async () => {
		simpleView.chosen = true;
		await render(Page, { data: data('') } as never);
		await page.getByRole('button', { name: 'Stand-in Search' }).click();
		await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
		expect(goto).toHaveBeenCalledWith('/players?q=kit', { replace: true, reset: false });
	});
});

describe('/players when Simple view turns off', () => {
	it('keeps the text a Simple search put in the address, and writes nothing', async () => {
		simpleView.chosen = true;
		where.url = new URL('http://localhost/players');
		const screen = await render(Page, { data: data('', 'doubles', 'everywhere') } as never);
		where.url = new URL('http://localhost/players?q=kit');
		await screen.rerender({ data: data('kit', 'doubles', 'everywhere') } as never);
		await expect.element(page.getByText('Simple search for "kit"')).toBeVisible();
		simpleView.chosen = false;
		await expect.element(page.getByText('Standard search for "kit"')).toBeVisible();
		await new Promise((done) => setTimeout(done, 100));
		expect(goto).not.toHaveBeenCalled();
	});
});

describe('/players with Simple view off', () => {
	it('is the standard Players page: its search and the rankings', async () => {
		await render(Page, { data: data('') } as never);
		await expect.element(page.getByRole('heading', { level: 1, name: 'Players' })).toBeVisible();
		await expect.element(page.getByText('Standard search for ""')).toBeVisible();
		await expect.element(page.getByText('Rankings search for ""')).toBeVisible();
		expect(page.getByText(/Simple search/).elements()).toHaveLength(0);
		await vi.waitFor(() => expect(document.title).toBe('Players · OPEN Pickleball'));
	});
});
