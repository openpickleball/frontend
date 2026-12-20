/**
 * Defect: a second Enter before the new club's page was there sent a second create (frontend#518),
 * and a club can't be deleted. Made-up clubs only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';
import { OSIER, deferred } from './clubs-testing.js';
import CreateClub from './create-club.svelte';

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const calls: string[] = [];

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('#lib/api/index.js', async (importOriginal) => {
	const actual = await importOriginal<Record<string, unknown>>();
	const createApi = actual.createApi as (options: {
		fetch: typeof fetch;
		getCookies: () => string;
	}) => unknown;
	const fakeFetch: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		const path = new URL(request.url).pathname;
		calls.push(`${request.method} ${path}`);
		if (path !== '/api/v1/clubs') return json({ status: 200, data: {} });
		return request.method === 'POST' ? json(OSIER, 201) : json([OSIER]);
	};
	return {
		...actual,
		api: createApi({
			fetch: (input, init) => fakeFetch(input, init),
			getCookies: () => 'csrftoken=x'
		})
	};
});

beforeEach(() => {
	calls.length = 0;
	vi.mocked(goto).mockReset().mockResolvedValue();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.clubs = [];
});
afterEach(() => session.reset());

const sent = (call: string) => calls.filter((made) => made === call).length;

async function typeName() {
	const screen = await render(CreateClub);
	const name = screen.getByRole('textbox', { name: 'Club name' });
	await name.click();
	await userEvent.keyboard('Osier Lane Club{Enter}');
	return screen;
}

it('sends one create for a second Enter before the new page is there', async () => {
	const { promise, resolve } = deferred<void>();
	vi.mocked(goto).mockReturnValue(promise);
	const screen = await typeName();
	await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
	await userEvent.keyboard('{Enter}');
	await new Promise((done) => setTimeout(done, 50));
	expect(sent('POST /api/v1/clubs')).toBe(1);
	await expect
		.element(screen.getByRole('button', { name: 'Create club' }))
		.toHaveAttribute('aria-busy', 'true');
	resolve();
});
