/**
 * Where the app goes after an organizer is closed (frontend#994). The last membership takes Organize
 * away, and its load would answer not found. So the app leaves first, and drops the membership after
 * that. Made-up names only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { goto, invalidateAll } from '$app/navigation';
import { reauthPrompt, session, type OrganizerMembership } from '#lib/features/auth/index.js';
// eslint-disable-next-line boundaries/dependencies -- waits for the read that a close leaves out
import { accountStateRead, settledClubs } from '#lib/features/auth/account-state.js';
import Page from './+page.svelte';

const EMAIL = 'caretaker@example.com';
const CLUB = { club: 'C-TEST-0001', name: 'Osier Lane Club', city: 'Fenwater', region: '' };
const ORG = 'Saltmarsh Open Play';
const MEMBERSHIP: OrganizerMembership = {
	organizer: 'G-TEST-0001',
	name: ORG,
	role: 'admin',
	verified: false,
	verification_requested: false,
	in_trial: false,
	listed: false,
	trial: null
};
const OTHER = { ...MEMBERSHIP, organizer: 'G-TEST-0002', name: 'Fenwick Ladder' };
const json = (body: unknown, status = 200) =>
	new Response(status === 204 ? null : JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});

/** What the made-up backend has and answers. */
const backend = {
	memberships: [] as OrganizerMembership[],
	clubs: [] as (typeof CLUB)[] | 'down',
	/** What the reads of the clubs wait for. */
	held: null as Promise<void> | null,
	closes: 0,
	status: 204,
	/** Who the cookie signs in. Null: no answer. */
	email: EMAIL as string | null,
	/** The two-factor step is too old for the next close. */
	oldStep: false,
	/** What the answer of a close waits for. */
	answer: null as Promise<void> | null
};
/** Every read and move, in order. */
let log: string[];

const fakeFetch: typeof fetch = async (input, init) => {
	const request = new Request(input, init);
	const path = new URL(request.url).pathname;
	if (path.endsWith('/close') && request.method === 'POST') {
		backend.closes += 1;
		if (backend.oldStep) {
			backend.oldStep = false;
			return json({ code: 'reauthentication_required', message: 'x', errors: [] }, 403);
		}
		await backend.answer;
		if (backend.status !== 503) {
			backend.memberships = backend.memberships.filter((m) => !path.includes(m.organizer));
		}
		return json({ code: 'not_found', message: 'Made up.', errors: [] }, backend.status);
	}
	if (path === '/api/v1/organizer/organizers') {
		log.push('read');
		return json(backend.memberships);
	}
	if (path === '/api/v1/clubs') {
		await backend.held;
		return backend.clubs === 'down' ? json({ code: 'x', message: 'x' }, 503) : json(backend.clubs);
	}
	if (path.endsWith('/auth/session')) {
		if (backend.email === null) throw new TypeError('Failed to fetch');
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
	goto: vi.fn(),
	invalidateAll: vi.fn(async () => {}),
	afterNavigate: vi.fn()
}));
const { where, navigating } = vi.hoisted(() => ({
	where: {
		route: { id: '/organizer' },
		params: {} as Record<string, string>,
		url: new URL('http://localhost/organizer')
	},
	navigating: { to: null as object | null, complete: null as Promise<void> | null }
}));
vi.mock('$app/state', () => ({ page: where, navigating }));

const inApp = () => session.organizers?.map((m) => m.name);

beforeEach(() => {
	log = [];
	where.route.id = '/organizer';
	where.params = {};
	Object.assign(navigating, { to: null, complete: null });
	Object.assign(backend, {
		memberships: [MEMBERSHIP],
		clubs: [],
		held: null,
		closes: 0,
		status: 204,
		email: EMAIL,
		oldStep: false,
		answer: null
	});
	vi.mocked(goto).mockImplementation(async (address) => {
		where.route.id = String(address);
		log.push(`goto with ${inApp()?.length}`);
	});
	vi.mocked(invalidateAll).mockImplementation(async () => {
		log.push('invalidate');
	});
	session.apply({ status: 'signed_in', email: EMAIL });
	session.organizers = [MEMBERSHIP];
	session.clubs = [];
	session.mfaEnrolled = true;
});
afterEach(async () => {
	await cleanup();
	reauthPrompt.settle(false);
	// The reads after a close are out still: with the same address, the next test would get their answers.
	await accountStateRead();
	await settledClubs();
	vi.clearAllMocks();
	session.reset();
});

type Screen = Awaited<ReturnType<typeof render>>;
const row = (screen: Screen) =>
	screen.getByRole('button', { name: `Close organizer, ${ORG}`, exact: true });

async function closeIt() {
	const screen = await render(Page, { data: { page: 1 }, params: {} } as never);
	await row(screen).click();
	await screen
		.getByRole('dialog')
		.getByRole('button', { name: 'Close organizer', exact: true })
		.click();
	return screen;
}
const said = (text = `${ORG} is closed.`) =>
	vi.waitFor(() => expect(toast).toHaveBeenCalledExactlyOnceWith(text));
/** Time for focus to go wrong after it went right. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 100));

it('stays with another organizer left, reads again, and focuses Your organizers', async () => {
	session.organizers = backend.memberships = [MEMBERSHIP, OTHER];
	const screen = await closeIt();
	await said();
	await expect.element(row(screen)).not.toBeInTheDocument();
	await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
	expect(goto).not.toHaveBeenCalled();
	await settled();
	expect(log).toEqual(['read']);
	const region = screen.getByRole('region', { name: 'Your organizers' }).element();
	expect(document.activeElement?.contains(region)).toBe(true);
	expect(document.activeElement).not.toBe(document.body);
});

describe('with the last one closed', () => {
	it('leaves to Home first, and only then drops the membership and reads again', async () => {
		await closeIt();
		await said();
		expect(goto).toHaveBeenCalledExactlyOnceWith('/', { replaceState: true });
		expect(log[0]).toBe('goto with 1');
		await vi.waitFor(() => expect(log).toContain('read'));
		expect(inApp()).toEqual([]);
	});

	it('does the same when it turns out to be gone', async () => {
		backend.status = 404;
		await closeIt();
		await said(
			`${ORG} isn't one of your organizers any more. It was closed, or you were removed from it.`
		);
		expect(goto).toHaveBeenCalledExactlyOnceWith('/', { replaceState: true });
		expect(log.slice(0, 2)).toEqual(['read', 'goto with 1']);
		expect(inApp()).toEqual([]);
	});

	it('stays on Organize for a club admin, with focus on its title', async () => {
		session.clubs = backend.clubs = [CLUB];
		const screen = await closeIt();
		await said();
		await expect.element(row(screen)).not.toBeInTheDocument();
		await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
		const title = screen.getByRole('heading', { level: 1, name: 'Organize' });
		await expect.element(title).toHaveFocus();
		await settled();
		await expect.element(title).toHaveFocus();
		expect(goto).not.toHaveBeenCalled();
		expect(invalidateAll).not.toHaveBeenCalled();
	});

	it('stays when the clubs could not be read, which their section says', async () => {
		session.clubs = null;
		session.clubsFailed = true;
		backend.clubs = 'down';
		const screen = await closeIt();
		await said();
		await expect.element(screen.getByRole('heading', { level: 1, name: 'Organize' })).toHaveFocus();
		expect(goto).not.toHaveBeenCalled();
		expect(invalidateAll).not.toHaveBeenCalled();
	});

	it('waits for the clubs before it decides, with no way out of the dialog', async () => {
		session.clubs = null;
		backend.clubs = [CLUB];
		let release!: () => void;
		backend.held = new Promise((resolve) => (release = resolve));
		const screen = await closeIt();
		await vi.waitFor(() => expect(backend.closes).toBe(1));
		await settled();
		await expect
			.element(screen.getByRole('dialog').getByRole('button', { name: 'Close organizer' }))
			.toHaveAttribute('aria-busy', 'true');
		expect(inApp()).toEqual([ORG]);
		release();
		await said();
		expect(goto).not.toHaveBeenCalled();
		await expect.element(screen.getByRole('heading', { level: 1, name: 'Organize' })).toHaveFocus();
	});

	it('moves nobody who went to another page meanwhile, and still drops it and says so', async () => {
		session.clubs = null;
		let release!: () => void;
		backend.held = new Promise((resolve) => (release = resolve));
		await closeIt();
		await vi.waitFor(() => expect(backend.closes).toBe(1));
		where.route.id = '/players';
		release();
		await said();
		expect(goto).not.toHaveBeenCalled();
		expect(inApp()).toEqual([]);
	});

	it('does nothing for another account that signed in while the clubs were read', async () => {
		session.clubs = null;
		let release!: () => void;
		backend.held = new Promise((resolve) => (release = resolve));
		await closeIt();
		await vi.waitFor(() => expect(backend.closes).toBe(1));
		session.apply({ status: 'signed_in', email: 'second@example.com' });
		session.organizers = [OTHER];
		session.clubs = [];
		release();
		await settled();
		expect(goto).not.toHaveBeenCalled();
		expect(toast).not.toHaveBeenCalled();
		expect(inApp()).toEqual([OTHER.name]);
	});
});

describe('while "Confirm it\'s you" is open', () => {
	async function asked() {
		backend.oldStep = true;
		const screen = await closeIt();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		return screen;
	}
	const action = (screen: Screen) =>
		screen.getByRole('dialog').getByRole('button', { name: 'Close organizer', exact: true });

	it('closes nothing for another account that signed in in another tab', async () => {
		await asked();
		backend.email = 'second@example.com';
		reauthPrompt.settle(true);
		await settled();
		expect(backend.closes).toBe(1);
		expect(toast).not.toHaveBeenCalled();
	});

	it('closes nothing once the player left the page, whatever they confirm', async () => {
		const screen = await asked();
		await screen.unmount();
		where.route.id = '/players';
		reauthPrompt.settle(true);
		await settled();
		expect(backend.closes).toBe(1);
		expect(inApp()).toEqual([ORG]);
		expect(toast).not.toHaveBeenCalled();
	});

	it('says that the server is out of reach, never that it may have worked', async () => {
		const screen = await asked();
		backend.email = null;
		reauthPrompt.settle(true);
		await expect
			.element(screen.getByRole('dialog').getByRole('alert'))
			.toHaveTextContent("We can't reach the server. Check your connection and try again.");
		await expect.element(action(screen)).toHaveAttribute('aria-disabled', 'false');
		expect(backend.closes).toBe(1);
		expect(log).toEqual([]);
		expect(inApp()).toEqual([ORG]);
	});
});

describe('while a close is out and the player comes back', () => {
	const dialogs = (screen: Screen) => screen.getByRole('dialog').elements();
	const held = (screen: Screen) =>
		expect.element(row(screen)).toHaveAttribute('aria-disabled', 'true');
	const free = (screen: Screen) =>
		expect.element(row(screen)).toHaveAttribute('aria-disabled', 'false');

	/** Back and Forward: the page is new, and the first close is still out. */
	async function cameBack() {
		session.organizers = backend.memberships = [MEMBERSHIP, OTHER];
		let release!: () => void;
		backend.answer = new Promise((resolve) => (release = resolve));
		const first = await closeIt();
		await vi.waitFor(() => expect(backend.closes).toBe(1));
		await first.unmount();
		const screen = await render(Page, { data: { page: 1 }, params: {} } as never);
		return { screen, release };
	}

	it('holds the button of that organizer only, and a press opens nothing', async () => {
		const { screen, release } = await cameBack();
		await held(screen);
		await expect
			.element(screen.getByRole('button', { name: `Close organizer, ${OTHER.name}` }))
			.toHaveAttribute('aria-disabled', 'false');
		(row(screen).element() as HTMLElement).click();
		await settled();
		expect(dialogs(screen)).toHaveLength(0);
		release();
		await said();
		await expect.element(row(screen)).not.toBeInTheDocument();
		expect(backend.closes).toBe(1);
	});

	it('frees it after a failure', async () => {
		backend.status = 503;
		const { screen, release } = await cameBack();
		await held(screen);
		backend.memberships = [MEMBERSHIP, OTHER];
		release();
		await vi.waitFor(() => expect(toast).toHaveBeenCalledOnce());
		await free(screen);
		await row(screen).click();
		await expect.element(screen.getByRole('dialog')).toBeVisible();
	});

	it('holds it while "Confirm it\'s you" is open, and frees it on Cancel', async () => {
		backend.oldStep = true;
		const first = await closeIt();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		await first.unmount();
		const screen = await render(Page, { data: { page: 1 }, params: {} } as never);
		await held(screen);
		reauthPrompt.settle(false);
		await free(screen);
	});

	it("does not hold another account's button", async () => {
		const { screen, release } = await cameBack();
		await held(screen);
		session.apply({ status: 'signed_in', email: 'second@example.com' });
		session.organizers = [MEMBERSHIP];
		await free(screen);
		release();
	});
});
