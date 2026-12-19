/**
 * Defect: a create with no clear answer only said that it failed (frontend#518). The club may exist,
 * and a second one can't be deleted. Made-up clubs only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';
import { OSIER } from './clubs-testing.js';
import CreateClub from './create-club.svelte';

const UNSURE = "We can't tell if the club was created. Check Organize before you try again.";

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const backend = { create: async (): Promise<Response> => json(OSIER, 201), calls: [] as string[] };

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
		backend.calls.push(`${request.method} ${path}`);
		if (path !== '/api/v1/clubs') return json({ status: 200, data: {} });
		return request.method === 'POST' ? backend.create() : json([OSIER]);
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
	backend.create = async () => json(OSIER, 201);
	backend.calls = [];
	vi.mocked(goto).mockReset().mockResolvedValue();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.clubs = [];
});
afterEach(() => session.reset());

const sent = (call: string) => backend.calls.filter((made) => made === call).length;

async function typeName() {
	const screen = await render(CreateClub);
	const name = screen.getByRole('textbox', { name: 'Club name' });
	await name.click();
	await userEvent.keyboard('Osier Lane Club{Enter}');
	return { screen, name };
}

it.each([
	['no answer', async () => Promise.reject(new TypeError('Failed to fetch'))],
	['a server error', async () => json({ code: 'error', message: 'x', errors: [] }, 500)]
])('after %s says that the club may exist, and reads the clubs again', async (_, create) => {
	backend.create = create;
	const { screen, name } = await typeName();
	await expect.element(screen.getByRole('alert')).toHaveTextContent(UNSURE);
	await expect.element(screen.getByRole('alert')).toHaveFocus();
	await expect.element(name).toHaveValue('Osier Lane Club');
	expect(sent('GET /api/v1/clubs')).toBe(1);
	expect(session.clubs).toEqual([OSIER]);
	expect(goto).not.toHaveBeenCalled();
});
