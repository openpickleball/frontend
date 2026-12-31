/**
 * Defect: when a save turned out to be by someone who is no admin of the club any more, the club was
 * gone from the page before the dialog worded the refusal, and that threw (frontend#518). The page
 * gives the club up by itself, as here. Made-up clubs only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import { OSIER } from './clubs-testing.js';
import ManageClubPage from './manage-club-page.svelte';

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
/** What the save gets. 0: no answer. */
let answer = 0;

async function backend(request: Request): Promise<Response> {
	if (request.method === 'PATCH') {
		if (answer === 0) throw new TypeError('Failed to fetch');
		if (answer !== 409) return json({ code: 'not_found', message: 'x', errors: [] }, answer);
		// Another read of the clubs was first to find out.
		session.clubs = [];
		return json({ code: 'name_locked', message: 'x', errors: [] }, 409);
	}
	const isClubs = new URL(request.url).pathname === '/api/v1/clubs';
	return json(isClubs ? [] : { status: 200, data: {} });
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

const unhandled: unknown[] = [];
const collect = (event: PromiseRejectionEvent) => {
	event.preventDefault();
	unhandled.push(event.reason);
};

beforeEach(() => {
	unhandled.length = 0;
	window.addEventListener('unhandledrejection', collect);
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
	session.clubs = [OSIER];
	session.mfaEnrolled = true;
});
afterEach(() => {
	window.removeEventListener('unhandledrejection', collect);
	session.reset();
});

it.each([
	['a 404', 404],
	['no answer', 0],
	['a server error', 503],
	['a locked name', 409]
])('gives up the club without an error after %s', async (_, status) => {
	answer = status;
	const screen = await render(ManageClubPage, { code: OSIER.club });
	await screen.getByRole('button', { name: 'Edit' }).click();
	const dialog = screen.getByRole('dialog');
	await dialog.getByRole('textbox', { name: 'City (optional)' }).fill('Saltmere');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect.element(dialog).not.toBeInTheDocument();
	expect(session.clubs).toEqual([]);
	// A rejection nobody handles is reported after the work that is queued now.
	await new Promise((done) => setTimeout(done, 50));
	expect(unhandled).toEqual([]);
});
