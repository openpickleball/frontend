/**
 * A close whose answer comes after the player moved on (frontend#994): they went Back and Forward, are
 * on another page of the organizer, or are on the way somewhere. Made-up names only.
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
	/** What the clubs are after the next read of them. */
	clubsNext: null as (typeof CLUB)[] | null,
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
		if (backend.status === 204) {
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
		const clubs = backend.clubs;
		if (backend.clubsNext) backend.clubs = backend.clubsNext;
		return clubs === 'down' ? json({ code: 'x', message: 'x' }, 503) : json(clubs);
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
		clubsNext: null,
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

/** The press, then the player leaves the page while the close is out. */
async function leftMeanwhile() {
	let answer!: () => void;
	backend.answer = new Promise((resolve) => (answer = resolve));
	const screen = await closeIt();
	await vi.waitFor(() => expect(backend.closes).toBe(1));
	await screen.unmount();
	return answer;
}
const organize = () => render(Page, { data: { page: 1 }, params: {} } as never);

it('frees the button of a new page after a 503', async () => {
	backend.status = 503;
	const answer = await leftMeanwhile();
	const screen = await organize();
	await expect.element(row(screen)).toHaveAttribute('aria-disabled', 'true');
	answer();
	await said(
		"We can't tell if that worked. Something went wrong on our side. Wait a moment, then try again."
	);
	await expect.element(row(screen)).toHaveAttribute('aria-disabled', 'false');
	await row(screen).click();
	await expect.element(screen.getByRole('dialog')).toBeVisible();
});

/** The player is on another page now. */
function on(route: string, code?: string) {
	where.route.id = route;
	where.params = code ? { code } : {};
}
const OWN = MEMBERSHIP.organizer.toLowerCase();
const MEMBERS = '/organizer/members/[code]';
const PLATFORMS = '/organizer/platforms/[code]';
const gone = () => vi.waitFor(() => expect(inApp()).not.toContain(ORG));

describe('on a page of the organizer that was closed', () => {
	it.each([MEMBERS, PLATFORMS])('goes from %s to Organize before it drops it', async (route) => {
		session.organizers = backend.memberships = [MEMBERSHIP, OTHER];
		const answer = await leftMeanwhile();
		on(route, OWN);
		answer();
		await said();
		expect(goto).toHaveBeenCalledExactlyOnceWith('/organizer', { replaceState: true });
		expect(log[0]).toBe('goto with 2');
		await gone();
	});

	it('goes to Home when nothing is left', async () => {
		const answer = await leftMeanwhile();
		on(MEMBERS, OWN);
		answer();
		await said();
		expect(goto).toHaveBeenCalledExactlyOnceWith('/', { replaceState: true });
		expect(log[0]).toBe('goto with 1');
		await gone();
	});

	it("moves nobody from another organizer's page", async () => {
		session.organizers = backend.memberships = [MEMBERSHIP, OTHER];
		const answer = await leftMeanwhile();
		on(MEMBERS, OTHER.organizer);
		answer();
		await said();
		expect(goto).not.toHaveBeenCalled();
		await gone();
	});

	it('goes again when another navigation overtook it', async () => {
		session.organizers = backend.memberships = [MEMBERSHIP, OTHER];
		const answer = await leftMeanwhile();
		on(MEMBERS, OWN);
		vi.mocked(goto).mockImplementationOnce(async () => on(PLATFORMS, OWN));
		answer();
		await said();
		expect(goto).toHaveBeenCalledTimes(2);
		expect(where.route.id).toBe('/organizer');
	});

	it('goes on to Home when the clubs turn out to be gone on arriving on Organize', async () => {
		session.clubs = [CLUB];
		const answer = await leftMeanwhile();
		on(MEMBERS, OWN);
		vi.mocked(goto).mockImplementationOnce(async (address) => {
			on(String(address));
			session.clubs = [];
		});
		answer();
		await said();
		expect(vi.mocked(goto).mock.calls.map(([address]) => address)).toEqual(['/organizer', '/']);
	});

	it('gives up after a few tries, and still says that it is closed', async () => {
		const answer = await leftMeanwhile();
		on(MEMBERS, OWN);
		vi.mocked(goto).mockImplementation(async () => {});
		answer();
		await said();
		expect(vi.mocked(goto).mock.calls.length).toBeLessThan(10);
		await gone();
	});

	it('says that it is closed also when leaving fails', async () => {
		const answer = await leftMeanwhile();
		on(MEMBERS, OWN);
		vi.mocked(goto).mockRejectedValue(new TypeError('Failed to fetch'));
		answer();
		await said();
		await gone();
	});
});

describe('while a navigation is under way', () => {
	function navigation() {
		let end!: () => void;
		let abort!: () => void;
		const complete = new Promise<void>((resolve, reject) => {
			end = resolve;
			abort = () => reject(new Error('navigation aborted'));
		});
		complete.catch(() => {});
		Object.assign(navigating, { to: {}, complete });
		return {
			abort,
			arrive(route: string, code?: string) {
				on(route, code);
				Object.assign(navigating, { to: null, complete: null });
				end();
			}
		};
	}

	it('waits for it, and leaves the player on the page they went to', async () => {
		const answer = await leftMeanwhile();
		on('/organizer');
		const back = navigation();
		answer();
		await settled();
		expect(goto).not.toHaveBeenCalled();
		expect(inApp()).toEqual([ORG]);
		back.arrive('/players');
		await said();
		expect(goto).not.toHaveBeenCalled();
		await gone();
	});

	it('looks again when another one replaced it', async () => {
		const answer = await leftMeanwhile();
		on('/organizer');
		const first = navigation();
		answer();
		await settled();
		const second = navigation();
		first.abort();
		await settled();
		expect(goto).not.toHaveBeenCalled();
		second.arrive(MEMBERS, OWN);
		await said();
		expect(goto).toHaveBeenCalledExactlyOnceWith('/', { replaceState: true });
	});
});

describe('with clubs that could not be read', () => {
	beforeEach(() => {
		session.clubs = null;
		session.clubsFailed = true;
		backend.clubs = 'down';
		// The next read would find none, which takes Organize away.
		backend.clubsNext = [];
	});

	it('stays on Organize, and reads only the memberships again', async () => {
		await closeIt();
		await said();
		await settled();
		expect(goto).not.toHaveBeenCalled();
		expect(invalidateAll).not.toHaveBeenCalled();
		expect(session.clubsFailed).toBe(true);
		expect(log).toEqual(['read']);
	});

	it('shows a membership that this read finds', async () => {
		const answer = await leftMeanwhile();
		on('/organizer');
		backend.memberships = [MEMBERSHIP, OTHER];
		answer();
		await said();
		await vi.waitFor(() => expect(inApp()).toEqual([OTHER.name]));
	});
});

describe('focus, when the last one goes and Organize stays for its clubs', () => {
	beforeEach(() => {
		session.clubs = backend.clubs = [CLUB];
	});
	const title = (screen: Screen) =>
		screen.getByRole('heading', { level: 1, name: 'Organize', exact: true });

	it('is on the title of the page the player came back to', async () => {
		const answer = await leftMeanwhile();
		const screen = await organize();
		(row(screen).element() as HTMLElement).focus();
		answer();
		await said();
		await expect.element(row(screen)).not.toBeInTheDocument();
		await expect.element(title(screen)).toHaveFocus();
	});

	it('stays on what the player is using', async () => {
		const answer = await leftMeanwhile();
		const screen = await organize();
		const club = screen.getByRole('link', { name: 'Create a club' });
		(club.element() as HTMLElement).focus();
		answer();
		await said();
		await settled();
		await expect.element(club).toHaveFocus();
	});

	it('is not touched on another page', async () => {
		const answer = await leftMeanwhile();
		const screen = await organize();
		on('/clubs/[code]', CLUB.club);
		answer();
		await said();
		await settled();
		await expect.element(title(screen)).not.toHaveFocus();
	});
});

describe('focus, when another organizer is left', () => {
	beforeEach(() => {
		session.organizers = backend.memberships = [MEMBERSHIP, OTHER];
	});
	const button = (screen: Screen, name: string) =>
		screen.getByRole('button', { name, exact: true }).element() as HTMLElement;

	it.each([`Close organizer, ${ORG}`, `Rename ${ORG}`])(
		'goes to Your organizers when it was on "%s" of the row that went',
		async (name) => {
			const answer = await leftMeanwhile();
			const screen = await organize();
			button(screen, name).focus();
			expect(document.activeElement).toBe(button(screen, name));
			answer();
			await said();
			await expect.element(row(screen)).not.toBeInTheDocument();
			await settled();
			const region = screen.getByRole('region', { name: 'Your organizers' }).element();
			expect(document.activeElement).not.toBe(document.body);
			expect(document.activeElement).toBe(region.parentElement);
		}
	);

	it("stays on the other organizer's row", async () => {
		const answer = await leftMeanwhile();
		const screen = await organize();
		const other = button(screen, `Close organizer, ${OTHER.name}`);
		other.focus();
		answer();
		await said();
		await expect.element(row(screen)).not.toBeInTheDocument();
		await settled();
		expect(document.activeElement).toBe(other);
	});
});
