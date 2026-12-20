/**
 * Defects (frontend#518). A second create with no clear answer compared the clubs with those from
 * after the first, so a club that the first one made was called missing. And after a server error
 * with no new club the form said that no answer came back. Made-up clubs only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session, type ClubProfile } from '#lib/features/auth/index.js';
import { OSIER, TARNWICK } from './clubs-testing.js';
import CreateClub from './create-club.svelte';

const CHECK = "We can't tell if the club was created. Check Organize before you try again.";
const NOT_THERE =
	"No answer came back, and the club isn't in your list. Wait a moment, then try again.";
const SERVER =
	"Something went wrong, and the club isn't in your list. Wait a moment, then try again.";

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
/** The status of each create, in order. 0: no answer. */
let creates: number[] = [];
/** What the read after each create finds, in order. */
let reads: ClubProfile[][] = [];

async function backend(request: Request): Promise<Response> {
	if (new URL(request.url).pathname !== '/api/v1/clubs') return json({ status: 200, data: {} });
	if (request.method !== 'POST') return json(reads.shift());
	const status = creates.shift();
	if (!status) throw new TypeError('Failed to fetch');
	return json({}, status);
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

async function form() {
	const screen = await render(CreateClub);
	await screen.getByRole('textbox', { name: 'Club name' }).fill('Osier Lane Club');
	const create = async () => {
		const left = reads.length;
		await screen.getByRole('button', { name: 'Create club' }).click();
		await expect.poll(() => reads.length).toBe(left - 1);
		await expect
			.element(screen.getByRole('button', { name: 'Create club' }))
			.toHaveAttribute('aria-disabled', 'false');
		return screen.getByRole('alert').element().textContent?.trim();
	};
	return create;
}

it.each<[string, ClubProfile[] | null, ClubProfile[]]>([
	['no club', [], [OSIER]],
	['another club', [TARNWICK], [OSIER, TARNWICK]],
	['an unknown list', null, [OSIER]]
])('still says that the club may be there on the second try, after %s', async (_, before, now) => {
	session.clubs = before;
	creates = [0, 0];
	reads = [now, now];
	const create = await form();
	expect(await create()).toBe(CHECK);
	expect(await create()).toBe(CHECK);
});

it('finds on the second try the club that the first read did not have yet', async () => {
	session.clubs = [];
	creates = [0, 503];
	reads = [[], [OSIER]];
	const create = await form();
	expect(await create()).toBe(NOT_THERE);
	expect(await create()).toBe(CHECK);
});

it('does not say that no answer came after a server error', async () => {
	session.clubs = [];
	creates = [503];
	reads = [[]];
	const create = await form();
	expect(await create()).toBe(SERVER);
});
