/**
 * Accepting an invite through the real services (frontend#517), against a backend that other tabs
 * and other people change meanwhile: which memberships count as new, and whose account it is. Only
 * `fetch` is a stand-in. Made-up organizers, addresses and keys only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(async () => {}),
	afterNavigate: vi.fn()
}));

const FIRST = 'first@example.com';
const SECOND = 'second@example.com';
const membership = (organizer: string, name: string): OrganizerMembership => ({
	organizer,
	name,
	role: 'match_manager',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
});
const OLD = membership('G-TEST-0001', 'Saltmarsh Open Play');
const ELSEWHERE = membership('G-TEST-0002', 'Fenwick Ladder');
const INVITING = membership('G-TEST-0003', 'Test Paddle League');

const REFUSED = "This invite can't be accepted.";

/** The backend: who the cookie signs in, each account's organizers, and the accept's answers. */
let signedIn: string | null;
let organizers: Record<string, OrganizerMembership[]>;
/** How many reads of the memberships fail from now on. */
let failingReads: number;
let answers: (() => Response)[];
let accepts: number;

const json = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' }
	});
const refuse = (status: number, code: string) => () =>
	json(status, { code, message: 'No.', errors: [] });
const notFound = refuse(404, 'not_found');
/** The backend took the invite, and its answer never came. */
const joinedButLost = () => {
	organizers[FIRST] = [...organizers[FIRST], INVITING];
	throw new TypeError('Failed to fetch');
};
const lost = () => {
	throw new TypeError('Failed to fetch');
};

async function backend(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	const request = new Request(input, init);
	const { pathname } = new URL(request.url);
	if (pathname.endsWith('/auth/session')) {
		return signedIn
			? json(200, {
					status: 200,
					data: { user: { email: signedIn }, methods: [] },
					meta: { is_authenticated: true }
				})
			: json(401, { status: 401, data: { flows: [] }, meta: { is_authenticated: false } });
	}
	if (pathname === '/api/v1/organizer/organizers') {
		if (failingReads > 0) {
			failingReads -= 1;
			return json(503, { code: 'unavailable', message: 'No.', errors: [] });
		}
		return json(200, organizers[signedIn ?? ''] ?? []);
	}
	if (pathname === '/api/v1/organizer/invites/accept') {
		accepts += 1;
		return (answers.shift() ?? notFound)();
	}
	return json(200, { status: 200, data: [] });
}

type Screen = Awaited<ReturnType<typeof render>>;
const open = () => render(Page, { params: { key: 'made-up-key' } } as never);
const button = (screen: Screen) => screen.getByRole('button', { name: 'Accept invite' });
const text = (screen: Screen) => screen.container.textContent ?? '';
const pause = () => new Promise((resolve) => setTimeout(resolve, 100));
/** Presses Accept, and waits until the page is done with it. */
async function press(screen: Screen) {
	(button(screen).element() as HTMLElement).click();
	await pause();
	await vi.waitFor(() => expect(screen.container.querySelector('[aria-busy="true"]')).toBeNull());
}

beforeEach(() => {
	vi.mocked(invalidateAll).mockClear();
	vi.stubGlobal('fetch', vi.fn(backend));
	signedIn = FIRST;
	organizers = { [FIRST]: [OLD], [SECOND]: [ELSEWHERE] };
	failingReads = 0;
	answers = [];
	accepts = 0;
	session.apply({ status: 'signed_in', email: FIRST });
	session.organizers = [OLD];
	session.mfaEnrolled = true;
	myCode.status = 'ready';
});
afterEach(() => {
	vi.unstubAllGlobals();
	myCode.reset();
	session.reset();
});

describe('a membership from somewhere else', () => {
	it.each([
		['a refusal', notFound],
		['a lost answer', lost],
		['a server failure', refuse(503, 'unavailable')]
	])('is not taken for this invite after %s', async (_, answer) => {
		// Accepted in another tab since this page read the memberships.
		organizers[FIRST] = [OLD, ELSEWHERE];
		answers = [answer];
		const screen = await open();
		await press(screen);
		expect(accepts).toBe(1);
		expect(text(screen)).not.toContain('You are now');
		await expect.element(screen.getByRole('alert')).toBeVisible();
	});

	it('is not taken for it on a second try either, after a clear refusal', async () => {
		answers = [notFound, notFound];
		const screen = await open();
		await press(screen);
		organizers[FIRST] = [OLD, ELSEWHERE];
		await press(screen);
		expect(accepts).toBe(2);
		expect(text(screen)).not.toContain('You are now');
		await expect.element(screen.getByText(REFUSED, { exact: true })).toBeVisible();
	});
});

describe('a lost answer', () => {
	it('counts as joined although an earlier read of the memberships failed', async () => {
		failingReads = 1;
		answers = [joinedButLost];
		const screen = await open();
		await press(screen);
		// Without the memberships nobody could tell later, so nothing went out.
		expect(accepts).toBe(0);
		await expect.element(screen.getByRole('alert')).toBeVisible();
		await press(screen);
		expect(accepts).toBe(1);
		await expect
			.element(screen.getByText(`You are now a match manager of ${INVITING.name}.`))
			.toBeVisible();
	});

	it('counts as joined on the next try, when the key is used up', async () => {
		answers = [
			() => {
				// The read that would settle it fails too.
				failingReads = 1;
				return joinedButLost();
			},
			notFound
		];
		const screen = await open();
		await press(screen);
		expect(text(screen)).not.toContain('You are now');
		await press(screen);
		await expect
			.element(screen.getByText(`You are now a match manager of ${INVITING.name}.`))
			.toBeVisible();
	});
});

describe('another tab changed who is signed in', () => {
	it('to another account: nothing is sent, and the page shows that account', async () => {
		const screen = await open();
		signedIn = SECOND;
		await press(screen);
		await expect.element(screen.getByText(SECOND)).toBeVisible();
		await expect.element(button(screen)).toBeVisible();
		expect(accepts).toBe(0);
		expect(text(screen)).not.toContain(FIRST);
		expect(text(screen)).not.toContain('You are now');
	});

	it('to nobody: nothing is sent, and the guard takes over', async () => {
		const screen = await open();
		signedIn = null;
		(button(screen).element() as HTMLElement).click();
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalled());
		await pause();
		expect(accepts).toBe(0);
		expect(session.isSignedIn).toBe(false);
		expect(text(screen)).not.toContain('You are now');
	});
});
