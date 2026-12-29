/**
 * Defect: after a save with no clear answer, typing the old value back sent nothing and closed the
 * club's edit as if it was saved, while the backend may hold the first change (frontend#518).
 * Made-up clubs only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import { OSIER } from './clubs-testing.js';
import ManageClubPage from './manage-club-page.svelte';

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const state = { sent: [] as unknown[], reads: 0, readFails: false, answers: [] as number[] };

async function backend(request: Request): Promise<Response> {
	const path = new URL(request.url).pathname;
	if (request.method === 'PATCH') {
		const changes = (await request.json()) as object;
		state.sent.push(changes);
		const status = state.answers.shift() ?? 200;
		if (status === 0) throw new TypeError('Failed to fetch');
		if (status === 409) return json({ code: 'name_locked', message: 'x', errors: [] }, 409);
		return status === 200 ? json({ ...OSIER, ...changes }) : json({}, status);
	}
	if (path !== '/api/v1/clubs') return json({ status: 200, data: {} });
	state.reads += 1;
	return state.readFails ? json({}, 500) : json([OSIER]);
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

beforeEach(() => {
	Object.assign(state, { sent: [], reads: 0, readFails: false, answers: [] });
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
	session.clubs = [OSIER];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

async function editing() {
	const screen = await render(ManageClubPage, { code: OSIER.club });
	const dialog = screen.getByRole('dialog');
	const field = (name: string) => dialog.getByRole('textbox', { name });
	const press = (name: string) => dialog.getByRole('button', { name }).click();
	const open = async () => {
		await screen.getByRole('button', { name: 'Edit' }).click();
		await expect.element(dialog).toBeVisible();
	};
	await open();
	return {
		dialog,
		open,
		press,
		name: field('Club name'),
		city: field('City (optional)'),
		region: field('State or region (optional)')
	};
}

it.each([
	['no answer', 0],
	['a server error', 500]
])('reads the clubs after %s, and sends the old value that is typed back', async (_, status) => {
	state.answers = [status];
	const { dialog, press, city } = await editing();
	await city.fill('Saltmere');
	await press('Save');
	await expect.element(dialog.getByRole('alert')).toBeVisible();
	expect(state.reads).toBe(1);
	await city.fill(OSIER.city);
	await press('Save');
	await expect.element(dialog).not.toBeInTheDocument();
	expect(state.sent).toEqual([{ city: 'Saltmere' }, { city: OSIER.city }]);
});

it('still sends it after Cancel and Edit when the clubs could not be read', async () => {
	state.answers = [0];
	state.readFails = true;
	const { dialog, open, press, city, region } = await editing();
	await city.fill('Saltmere');
	await press('Save');
	await expect.element(dialog.getByRole('alert')).toBeVisible();
	await press('Cancel');
	await expect.element(dialog).not.toBeInTheDocument();
	await open();
	await region.fill('South Fen');
	await press('Save');
	await expect.element(dialog).not.toBeInTheDocument();
	expect(state.sent.at(-1)).toEqual({ city: OSIER.city, region: 'South Fen' });
	// That one succeeded, so the next sends only what changes.
	await open();
	await region.fill('West Fen');
	await press('Save');
	await expect.element(dialog).not.toBeInTheDocument();
	expect(state.sent.at(-1)).toEqual({ region: 'West Fen' });
});

it('forgets it after Cancel and Edit when the clubs were read', async () => {
	state.answers = [0];
	const { dialog, open, press, city } = await editing();
	await city.fill('Saltmere');
	await press('Save');
	await expect.element(dialog.getByRole('alert')).toBeVisible();
	expect(state.reads).toBe(1);
	await press('Cancel');
	await expect.element(dialog).not.toBeInTheDocument();
	await open();
	await press('Save');
	await expect.element(dialog).not.toBeInTheDocument();
	expect(state.sent).toHaveLength(1);
});

it('never sends a name again that turned out to be locked', async () => {
	state.answers = [0, 409];
	const { dialog, press, name, city } = await editing();
	await name.fill('Another name');
	await press('Save');
	await expect.element(dialog.getByRole('alert')).toBeVisible();
	await press('Save');
	await expect.element(name).toHaveAttribute('readonly');
	await city.fill('Saltmere');
	await press('Save');
	await expect.element(dialog).not.toBeInTheDocument();
	expect(state.sent.at(-1)).toEqual({ city: 'Saltmere' });
});
