/**
 * Defect: after a create with no clear answer the form always said to check Organize (frontend#518),
 * also when the player has no such page, or the clubs read after it shows that the club is not there.
 * Made-up clubs only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { session, type ClubProfile } from '#lib/features/auth/index.js';
import { OSIER, TARNWICK } from './clubs-testing.js';
import CreateClub from './create-club.svelte';

const CHECK = "We can't tell if the club was created. Check Organize before you try again.";
const NOT_THERE =
	"No answer came back, and the club isn't in your list. Wait a moment, then try again.";
const RELOAD =
	"We can't tell if the club was created. Reload this page before you try again. If the club was created, it's under Organize.";

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
/** What the read after the create finds. Null: it fails. */
let after: ClubProfile[] | null = [];

async function backend(request: Request): Promise<Response> {
	if (new URL(request.url).pathname !== '/api/v1/clubs') return json({ status: 200, data: {} });
	if (request.method === 'POST') throw new TypeError('Failed to fetch');
	return after ? json(after) : json({}, 500);
}
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('#lib/api/index.js', async (importOriginal) => {
	const actual = await importOriginal<Record<string, unknown>>();
	const createApi = actual.createApi as (options: {
		fetch: typeof fetch;
		getCookies: () => string;
	}) => unknown;
	const fakeFetch: typeof fetch = async (input, init) => backend(new Request(input, init));
	return {
		...actual,
		api: createApi({
			fetch: (input, init) => fakeFetch(input, init),
			getCookies: () => 'csrftoken=x'
		})
	};
});

beforeEach(() => session.apply({ status: 'signed_in', email: 'player@example.com' }));
afterEach(() => session.reset());

it.each<[string, ClubProfile[] | null, ClubProfile[] | null, string]>([
	['a first club that is there', [], [OSIER], CHECK],
	['no club', [], [], NOT_THERE],
	['only the clubs from before', [TARNWICK], [TARNWICK], NOT_THERE],
	['a new club beside the others', [TARNWICK], [OSIER, TARNWICK], CHECK],
	['any club, when the list from before was unknown', null, [TARNWICK], CHECK],
	['nothing, because it failed', [], null, RELOAD],
	['nothing, because it failed, beside the others', [TARNWICK], null, RELOAD]
])('says what to do when the read finds %s', async (_, before, found, text) => {
	session.clubs = before;
	after = found;
	const screen = await render(CreateClub);
	await screen.getByRole('textbox', { name: 'Club name' }).click();
	await userEvent.keyboard('Osier Lane Club{Enter}');
	const alert = screen.getByRole('alert');
	await expect.element(alert).toBeVisible();
	expect(alert.element().textContent?.trim()).toBe(text);
	await expect.element(alert).toHaveFocus();
});
