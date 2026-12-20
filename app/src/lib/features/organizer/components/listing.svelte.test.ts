/** Listing an organizer on openpb.org, on "Your organizers" (frontend#512). Made-up organizers only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import YourOrganizers from './your-organizers.svelte';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
// The account that is signed in here is the one the backend knows, unless a test says otherwise.
const { refreshSession, fresh } = vi.hoisted(() => ({ refreshSession: vi.fn(), fresh: vi.fn() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession
}));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	setOrganizerListing: vi.fn(),
	freshMembership: fresh
}));
const setListing = vi.mocked(services.setOrganizerListing);

const ORG = 'Fenwick Ladder';
const CODE = 'G-TEST-0002';
const VERIFIED: OrganizerMembership = {
	organizer: CODE,
	name: ORG,
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	listed: false,
	trial: null
};
const LISTED = { ...VERIFIED, listed: true };
const NOT_ALLOWED = `You can't change the listing of ${ORG} right now. You may not be an admin any more. If you became one lately, you may have to wait.`;

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'It failed.',
		fields: {},
		...fields
	});

type Screen = Awaited<ReturnType<typeof render>>;
const dialog = (screen: Screen) => screen.getByRole('dialog');
const listButton = (screen: Screen) =>
	screen.getByRole('button', { name: `List on openpb.org, ${ORG}`, exact: true });
const takeOffButton = (screen: Screen) =>
	screen.getByRole('button', { name: `Take off openpb.org, ${ORG}`, exact: true });
const action = (screen: Screen, name = 'List organizer') =>
	dialog(screen).getByRole('button', { name, exact: true });
const focused = () => document.activeElement?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

async function opened(membership: OrganizerMembership = VERIFIED) {
	session.organizers = [membership];
	const screen = await render(YourOrganizers);
	await (membership.listed ? takeOffButton(screen) : listButton(screen)).click();
	await expect.element(dialog(screen)).toBeVisible();
	return screen;
}
async function refusedWith(fields: Partial<AppErrorFields>) {
	setListing.mockRejectedValue(error(fields));
	const screen = await opened();
	await action(screen).click();
	return screen;
}

beforeEach(() => {
	vi.resetAllMocks();
	refreshSession.mockImplementation(async () => ({ status: 'signed_in', email: session.email }));
	fresh.mockImplementation(
		async (code: string) => session.organizers!.find((m) => m.organizer === code) ?? null
	);
	setListing.mockImplementation(async (code, listed) => {
		session.organizers = session.organizers!.map((m) =>
			m.organizer === code ? { ...m, listed } : m
		);
	});
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('the row', () => {
	const buttons = async (membership: OrganizerMembership) => {
		session.organizers = [membership];
		const screen = await render(YourOrganizers);
		await expect.element(screen.getByRole('link').first()).toBeVisible();
		return screen
			.getByRole('button', { name: /openpb\.org/ })
			.elements()
			.map((button) => button.getAttribute('aria-label'));
	};

	it.each([
		['a verified one, not listed', VERIFIED, ['List on openpb.org, Fenwick Ladder']],
		['a listed one', LISTED, ['Take off openpb.org, Fenwick Ladder']],
		['one that is not verified', { ...VERIFIED, verified: false }, []],
		['a match manager', { ...VERIFIED, role: 'match_manager' as const }, []],
		['a match manager of a listed one', { ...LISTED, role: 'match_manager' as const }, []]
	])('has the right button for %s', async (_, membership, names) => {
		expect(await buttons(membership)).toEqual(names);
	});
});

describe('listing', () => {
	it('says what becomes public, whose name it may be and the age before anything is sent', async () => {
		const screen = await opened();
		await expect.element(dialog(screen)).toHaveAccessibleName(`List ${ORG} on openpb.org?`);
		for (const text of [
			`Anyone can then see the name ${ORG} and its OPEN Code, ${CODE}, on openpb.org, without signing in.`,
			'Anyone who sees that code on a match can then find the name. If the name is yours, it names you.',
			'You must be 18 or older to list an organizer. Any admin can take it off at any time.'
		]) {
			await expect
				.element(dialog(screen))
				.toHaveAccessibleDescription(expect.stringContaining(text));
		}
		const link = dialog(screen).getByRole('link', { name: 'See the list (opens in a new tab)' });
		await expect.element(link).toHaveAttribute('href', 'https://openpb.org/organizers/');
		await expect.element(link).toHaveAttribute('target', '_blank');
		await expect.element(dialog(screen).getByRole('button', { name: 'Cancel' })).toHaveFocus();
		expect(setListing).not.toHaveBeenCalled();
	});

	it('lists it, closes, says so, and gives focus back to the button, which now takes it off', async () => {
		const screen = await opened();
		await action(screen).click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(setListing.mock.calls).toEqual([[CODE, true]]);
		expect(toast).toHaveBeenCalledExactlyOnceWith('Listed on openpb.org', {
			description: `${ORG} shows there within a few minutes.`
		});
		await expect.element(takeOffButton(screen)).toHaveFocus();
	});

	it('changes nothing on Cancel, and gives focus back', async () => {
		const screen = await opened();
		await dialog(screen).getByRole('button', { name: 'Cancel' }).click();
		await expect.element(listButton(screen)).toHaveFocus();
		expect(setListing).not.toHaveBeenCalled();
	});

	it('cannot close or be sent again while it is out', async () => {
		let answer!: () => void;
		setListing.mockReturnValue(new Promise<void>((resolve) => (answer = resolve)));
		const screen = await opened();
		await action(screen).click();
		await expect.element(action(screen)).toHaveAttribute('aria-busy', 'true');
		(action(screen).element() as HTMLElement).click();
		(dialog(screen).getByRole('button', { name: 'Cancel' }).element() as HTMLElement).click();
		await userEvent.keyboard('{Escape}');
		await new Promise((resolve) => setTimeout(resolve, 50));
		await expect.element(dialog(screen)).toBeVisible();
		expect(setListing).toHaveBeenCalledOnce();
		answer();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
	});
});

describe('taking it off', () => {
	it('says what goes and who can undo it, then takes it off', async () => {
		const screen = await opened(LISTED);
		await expect.element(dialog(screen)).toHaveAccessibleName(`Take ${ORG} off openpb.org?`);
		for (const text of [
			'Its name and OPEN Code come off the public list, usually within a few minutes.',
			'An admin aged 18 or older can list it again.'
		]) {
			await expect
				.element(dialog(screen))
				.toHaveAccessibleDescription(expect.stringContaining(text));
		}
		await expect
			.element(dialog(screen).getByRole('link', { name: 'See the list (opens in a new tab)' }))
			.toBeVisible();
		await action(screen, 'Take off').click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(setListing.mock.calls).toEqual([[CODE, false]]);
		expect(toast).toHaveBeenCalledExactlyOnceWith('Taken off openpb.org', {
			description: `${ORG} is gone from the list within a few minutes.`
		});
		await expect.element(listButton(screen)).toHaveFocus();
	});
});

describe('a refusal', () => {
	it.each([
		[
			'the age',
			{ kind: 'conflict', status: 409, code: 'listing_age' } as const,
			'You must be 18 or older to list an organizer. OPEN goes by the birth month and year in your player profile.'
		],
		[
			'an organizer that is not verified any more',
			{ kind: 'conflict', status: 409, code: 'listing_unverified' } as const,
			`OPEN must verify ${ORG} before it can be listed.`
		],
		['a 404', { kind: 'not_found', status: 404 } as const, NOT_ALLOWED],
		['a plain 403', { kind: 'forbidden', status: 403, code: 'forbidden' } as const, NOT_ALLOWED],
		[
			'a limit',
			{ kind: 'throttled', status: 429, retryAfter: 60 } as const,
			'Too many requests. Try again in a minute.'
		],
		['a lost connection', { kind: 'network', status: null } as const, 'It failed.']
	])(
		'for %s shows its own text, with focus on it, and the dialog stays',
		async (_, fields, text) => {
			const screen = await refusedWith(fields);
			await vi.waitFor(() => expect(focused()).toBe(text));
			await expect.element(dialog(screen)).toBeVisible();
			await expect.element(action(screen)).toHaveAttribute('aria-busy', 'false');
			expect(toast).not.toHaveBeenCalled();
		}
	);

	it('is gone when the dialog opens again', async () => {
		const screen = await refusedWith({});
		await vi.waitFor(() => expect(focused()).toBe('It failed.'));
		await dialog(screen).getByRole('button', { name: 'Cancel' }).click();
		await listButton(screen).click();
		await expect.element(dialog(screen)).toBeVisible();
		expect(dialog(screen).getByRole('alert').elements()).toHaveLength(0);
	});

	it('points to two-factor when there is none, and sends nothing', async () => {
		session.mfaEnrolled = false;
		const screen = await opened();
		await expect
			.element(dialog(screen))
			.toMatchTextContent('Turn on two-factor sign-in to change the listing.');
		await expect
			.element(dialog(screen).getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
		await expect.element(action(screen)).not.toBeInTheDocument();
	});

	it('points to two-factor after a 403 mfa_required, with focus on it', async () => {
		const screen = await refusedWith({ kind: 'forbidden', status: 403, code: 'mfa_required' });
		await vi.waitFor(() => expect(focused()).toContain('Set up two-factor'));
		await dialog(screen).getByRole('button', { name: 'Close' }).click();
		await expect.element(listButton(screen)).toHaveFocus();
	});

	it('stays, with its reason, when it took the row away, and focus is not lost', async () => {
		setListing.mockImplementation(async () => {
			session.organizers = [{ ...VERIFIED, organizer: 'G-TEST-0009', name: 'Saltmarsh Open Play' }];
			throw error({ kind: 'not_found', status: 404 });
		});
		const screen = await opened();
		await action(screen).click();
		await vi.waitFor(() => expect(focused()).toBe(NOT_ALLOWED));
		await dialog(screen).getByRole('button', { name: 'Cancel' }).click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(document.activeElement).not.toBe(document.body);
	});
});

describe('another account', () => {
	it('closes the dialog, and the old answer does nothing', async () => {
		let answer!: () => void;
		setListing.mockReturnValue(
			new Promise<void>((_, reject) => (answer = () => reject(new services.AccountChanged())))
		);
		const screen = await opened();
		await action(screen).click();
		await expect.element(action(screen)).toHaveAttribute('aria-busy', 'true');
		session.apply({ status: 'signed_in', email: 'second@example.com' });
		session.organizers = [{ ...VERIFIED, organizer: 'G-TEST-0003', name: 'Saltmarsh Open Play' }];
		session.mfaEnrolled = true;
		await expect.element(dialog(screen), { timeout: 2000 }).not.toBeInTheDocument();
		answer();
		await screen.getByRole('button', { name: 'List on openpb.org, Saltmarsh Open Play' }).click();
		await expect
			.element(dialog(screen))
			.toHaveAccessibleName('List Saltmarsh Open Play on openpb.org?');
		await expect.element(action(screen)).toHaveAttribute('aria-busy', 'false');
		expect(dialog(screen).getByRole('alert').elements()).toHaveLength(0);
		expect(toast).not.toHaveBeenCalled();
	});
});
