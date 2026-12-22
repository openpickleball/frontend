/**
 * Defect: a club admin who lost their one organizer membership pressed the listing button, or sent
 * the change, and nothing said why it did not work (frontend#512). The read after the refusal
 * empties the memberships, Organize drops the organizer part for a club admin, and the reason went
 * with it. Made-up names only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import Page from './+page.svelte';

const EMAIL = 'caretaker@example.com';
const CLUB = { club: 'C-TEST-0001', name: 'Osier Lane Club', city: 'Fenwater', region: '' };
const MEMBERSHIP: OrganizerMembership = {
	organizer: 'G-TEST-0002',
	name: 'Fenwick Ladder',
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	listed: false,
	trial: null
};
const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
const refused = (status: number) => () => json({ code: 'x', message: 'Made-up.' }, status);

/** What the made-up backend has and answers. */
const backend = {
	email: EMAIL,
	memberships: [] as OrganizerMembership[],
	change: refused(404),
	puts: 0,
	/** What the next read of the memberships waits for. */
	held: null as Promise<void> | null,
	reads: 0
};

const fakeFetch: typeof fetch = async (input, init) => {
	const request = new Request(input, init);
	const path = new URL(request.url).pathname;
	if (path.endsWith('/listing') && request.method === 'PUT') {
		backend.puts += 1;
		backend.memberships = [];
		return backend.change();
	}
	if (path === '/api/v1/organizer/organizers') {
		backend.reads += 1;
		await backend.held;
		return json(backend.memberships);
	}
	if (path === '/api/v1/clubs') return json([CLUB]);
	if (path.endsWith('/auth/session')) {
		return json({ status: 200, data: { user: { email: backend.email } }, meta: {} });
	}
	if (path.endsWith('/account/authenticators')) {
		return json({ status: 200, data: [{ type: 'totp', created_at: 1, last_used_at: null }] });
	}
	if (path.startsWith('/api/v1/')) return json({ items: [], count: 0 });
	return json({ status: 200, data: {} });
};

vi.mock('#lib/api/index.js', async (importOriginal) => {
	const actual = await importOriginal<Record<string, unknown>>();
	const createApi = actual.createApi as (options: {
		fetch: typeof fetch;
		getCookies: () => string;
	}) => unknown;
	return {
		...actual,
		api: createApi({
			fetch: (input, init) => fakeFetch(input, init),
			getCookies: () => 'csrftoken=made-up'
		})
	};
});
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(async () => {}),
	afterNavigate: vi.fn()
}));

beforeEach(() => {
	Object.assign(backend, {
		email: EMAIL,
		memberships: [MEMBERSHIP],
		change: refused(404),
		puts: 0,
		held: null,
		reads: 0
	});
	session.apply({ status: 'signed_in', email: EMAIL });
	session.organizers = [MEMBERSHIP];
	session.clubs = [CLUB];
	session.mfaEnrolled = true;
});
afterEach(() => {
	vi.clearAllMocks();
	session.reset();
});

const NOT_ALLOWED =
	"You can't change the listing of Fenwick Ladder right now. You may not be an admin any more. If you became one lately, you may have to wait.";
const UNCLEAR =
	"We can't tell if that worked. Something went wrong on our side. Wait a moment, then try again.";

type Screen = Awaited<ReturnType<typeof render>>;
const listButton = (screen: Screen) =>
	screen.getByRole('button', { name: 'List on openpb.org, Fenwick Ladder' });
const show = () => render(Page, { data: { page: 1 }, params: {} } as never);

/** The organizer part is gone, and the club admin keeps the page. */
async function onlyClubsLeft(screen: Screen) {
	await expect.element(listButton(screen)).not.toBeInTheDocument();
	await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
	await expect.element(screen.getByRole('link', { name: /^Osier Lane Club/ })).toBeVisible();
}

it('says why when the press finds that the membership is gone', async () => {
	const screen = await show();
	backend.memberships = [];
	await listButton(screen).click();
	await onlyClubsLeft(screen);
	await vi.waitFor(() => expect(toast).toHaveBeenCalledExactlyOnceWith(NOT_ALLOWED));
});

it.each([
	['refused', 404, NOT_ALLOWED],
	['unclear', 503, UNCLEAR]
])('says why when a sent change is %s and the membership is gone', async (_, status, text) => {
	backend.change = refused(status);
	const screen = await show();
	await listButton(screen).click();
	await screen.getByRole('button', { name: 'List organizer' }).click();
	await onlyClubsLeft(screen);
	expect(backend.puts).toBe(1);
	await vi.waitFor(() => expect(toast).toHaveBeenCalledExactlyOnceWith(text));
});

it.each(['the press', 'a sent change'])(
	'says nothing to another account that signed in here during %s',
	async (moment) => {
		const screen = await show();
		let release!: () => void;
		const hold = () => (backend.held = new Promise((resolve) => (release = resolve)));
		if (moment === 'the press') hold();
		await listButton(screen).click();
		if (moment === 'a sent change') {
			await expect.element(screen.getByRole('dialog')).toBeVisible();
			hold();
			const before = backend.reads;
			await screen.getByRole('button', { name: 'List organizer' }).click();
			await vi.waitFor(() => expect(backend.reads).toBeGreaterThan(before));
		} else {
			await vi.waitFor(() => expect(backend.reads).toBeGreaterThan(0));
		}
		backend.email = 'second@example.com';
		backend.memberships = [];
		session.apply({ status: 'signed_in', email: 'second@example.com' });
		session.organizers = [];
		session.clubs = [CLUB];
		release();
		await onlyClubsLeft(screen);
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(toast).not.toHaveBeenCalled();
	}
);
