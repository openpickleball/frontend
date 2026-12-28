/**
 * "Search by" on `/players` (frontend#1000): Name or OPEN Code, as before, or Place. The address
 * says only which, the name goes along both ways, and the ranking's picks come back.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { tick } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto, onNavigate } from '$app/navigation';
import { loadPlayersByPlace } from '#lib/features/find-players/index.js';
import type { RankingFormat } from '#lib/features/rankings/index.js';

vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	onNavigate: vi.fn(),
	snapshot: vi.fn()
}));
const where = vi.hoisted(() => ({ url: new URL('http://localhost/players') }));
vi.mock('$app/state', () => ({ page: where, navigating: { type: null } }));
vi.mock('#lib/features/rankings/index.js', async (actual) => {
	const Stub = (await import('./search-stub.test.svelte')).default;
	return {
		...(await actual<object>()),
		RankingsPage: (anchor: unknown, props: { format: string; area: string }) =>
			Stub(anchor as never, {
				kind: 'Rankings',
				get query() {
					return `${props.format} ${props.area}`;
				}
			})
	};
});
// Nothing answers, so typing a name shows no results.
vi.stubGlobal('fetch', () => new Promise(() => {}));

const { default: Page } = await import('./+page.svelte');
await loadPlayersByPlace();

type Data = { by?: 'place'; q: string; format: RankingFormat; area: string };
const data = (more: Partial<Data> = {}) => ({
	params: {},
	data: { q: '', format: 'doubles', area: 'everywhere', ...more } as never
});
/** Opens the page at an address, as SvelteKit would: the address and the data agree. */
function at(search: string) {
	where.url = new URL(`http://localhost/players${search}`);
	const params = where.url.searchParams;
	return data({
		by: params.get('by') === 'place' ? 'place' : undefined,
		q: params.get('q') ?? '',
		format: (params.get('format') ?? 'doubles') as RankingFormat,
		area: params.get('area') ?? 'everywhere'
	});
}

const byPlace = () => page.getByRole('radio', { name: 'Place' });
const byName = () => page.getByRole('radio', { name: 'Name or OPEN Code' });
const nameBox = () => page.getByRole('searchbox', { name: 'Name or OPEN Code' });
const placeName = () => page.getByRole('searchbox', { name: 'Name (optional)' });
const lastAddress = () => vi.mocked(goto).mock.lastCall?.[0];

beforeEach(() => vi.mocked(goto).mockClear());

describe('Search by on /players', () => {
	it('opens on Name or OPEN Code, with the rankings, and writes nothing', async () => {
		await render(Page, at(''));
		await expect.element(page.getByRole('group', { name: 'Search by' })).toBeVisible();
		await expect.element(byName()).toBeChecked();
		await expect.element(page.getByText('Rankings search for "doubles everywhere"')).toBeVisible();
		expect(goto).not.toHaveBeenCalled();
	});

	it('shows the place form and no rankings at ?by=place, and writes nothing', async () => {
		await render(Page, at('?by=place'));
		await expect.element(byPlace()).toBeChecked();
		await expect.element(page.getByRole('combobox', { name: 'City' })).toBeVisible();
		expect(nameBox().elements()).toHaveLength(0);
		expect(page.getByText(/Rankings search/).elements()).toHaveLength(0);
		expect(goto).not.toHaveBeenCalled();
	});

	it('drops anything else from an address with ?by=place', async () => {
		await render(Page, at('?by=place&q=kit&format=singles'));
		await vi.waitFor(() => expect(lastAddress()).toBe('/players?by=place'));
		await expect.element(placeName()).toHaveValue('');
	});

	it('carries the name both ways, and keeps it out of the address of a place', async () => {
		const screen = await render(Page, at('?format=singles&area=region&q=kit'));
		await byPlace().click();
		await expect.element(placeName()).toHaveValue('kit');
		expect(goto).toHaveBeenLastCalledWith('/players?by=place', { replace: true, reset: false });
		await screen.rerender(at('?by=place'));
		await expect.element(placeName()).toHaveValue('kit');

		await placeName().fill('ashd');
		expect(goto).toHaveBeenCalledOnce();
		await byName().click();
		await expect.element(nameBox()).toHaveValue('ashd');
		await vi.waitFor(() =>
			expect(lastAddress()).toBe('/players?format=singles&area=region&q=ashd')
		);
	});

	it('brings the rankings back on the picks they were on', async () => {
		const screen = await render(Page, at('?format=singles&area=region'));
		await byPlace().click();
		await screen.rerender(at('?by=place'));
		await byName().click();
		await expect.element(page.getByText('Rankings search for "singles region"')).toBeVisible();
		expect(lastAddress()).toBe('/players?format=singles&area=region');
	});

	it('follows an address it did not write, such as the Players link and Back', async () => {
		const screen = await render(Page, at('?by=place'));
		await placeName().fill('kit');
		await screen.rerender(at(''));
		await expect.element(byName()).toBeChecked();
		await expect.element(nameBox()).toHaveValue('');
		await screen.rerender(at('?by=place'));
		await expect.element(byPlace()).toBeChecked();
		await expect.element(placeName()).toHaveValue('');
		expect(goto).not.toHaveBeenCalled();
	});

	it('gives each Back or Forward a new form, and keeps it on a change of its own', async () => {
		vi.mocked(onNavigate).mockClear();
		const screen = await render(Page, at('?format=singles&q=kit'));
		await byPlace().click();
		const city = page.getByRole('combobox', { name: 'City' });
		await expect.element(city).toBeVisible();
		const form = city.element();
		await screen.rerender(at('?by=place'));
		expect(city.element()).toBe(form);

		const arrive = vi.mocked(onNavigate).mock.calls[0][0];
		const go = (type: 'link' | 'popstate') =>
			arrive({ type, to: { route: { id: '/players' } } } as never);
		void go('link');
		await tick();
		expect(city.element()).toBe(form);
		await expect.element(placeName()).toHaveValue('kit');

		void go('popstate');
		await tick();
		expect(form.isConnected).toBe(false);
		await expect.element(city).toBeVisible();
		await expect.element(placeName()).toHaveValue('');
	});
});
