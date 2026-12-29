/** Closing an organizer for good, on "Your organizers" (frontend#994). Made-up organizers only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { ReauthCancelled, session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import YourOrganizers from './your-organizers.svelte';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));
vi.mock('$app/state', () => ({
	page: { route: { id: '/organizer' }, params: {} },
	navigating: { to: null }
}));
// The account that is signed in here is the one the backend knows, unless a test says otherwise.
const { refreshSession, loadAccountState } = vi.hoisted(() => ({
	refreshSession: vi.fn(),
	loadAccountState: vi.fn()
}));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession,
	loadAccountState
}));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	closeOrganizer: vi.fn()
}));
const close = vi.mocked(services.closeOrganizer);
/** Stands for the POST: the check runs before it, as in the real `closeOrganizer`. */
const post = vi.fn<(organizer: string) => Promise<'closed' | 'gone'>>();

const ORG = 'Saltmarsh Open Play';
const CODE = 'G-TEST-0001';
const UNVERIFIED: OrganizerMembership = {
	organizer: CODE,
	name: ORG,
	role: 'admin',
	verified: false,
	verification_requested: false,
	in_trial: false,
	listed: false,
	trial: null
};
const OTHER = { ...UNVERIFIED, organizer: 'G-TEST-0002', name: 'Fenwick Ladder', verified: true };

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
const opener = (screen: Screen) =>
	screen.getByRole('button', { name: `Close organizer, ${ORG}`, exact: true });
const action = (screen: Screen) =>
	dialog(screen).getByRole('button', { name: 'Close organizer', exact: true });
const cancel = (screen: Screen) => dialog(screen).getByRole('button', { name: 'Cancel' });
const buttons = (screen: Screen) =>
	dialog(screen)
		.getByRole('button')
		.elements()
		.map((button) => button.textContent?.trim());
const names = () => session.organizers?.map((m) => m.name);

async function opened() {
	const screen = await render(YourOrganizers);
	await opener(screen).click();
	await expect.element(dialog(screen)).toBeVisible();
	return screen;
}
async function refusedWith(fields: Partial<AppErrorFields>) {
	post.mockRejectedValue(error(fields));
	const screen = await opened();
	await action(screen).click();
	return screen;
}

beforeEach(() => {
	vi.resetAllMocks();
	refreshSession.mockImplementation(async () => ({ status: 'signed_in', email: session.email }));
	close.mockImplementation(async (organizer, options) => {
		await (options as { check?: () => Promise<void> } | undefined)?.check?.();
		return post(organizer);
	});
	post.mockResolvedValue('closed');
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [UNVERIFIED, OTHER];
	session.clubs = [];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('the dialog', () => {
	it('says what a close does before anything is sent, with focus on Cancel', async () => {
		const screen = await opened();
		await expect.element(dialog(screen)).toHaveAccessibleName(`Close ${ORG}?`);
		for (const text of [
			'This is permanent. Nobody can open it again, not even OPEN.',
			'It leaves Your organizers for every member, and nobody can act for it any more. Open invites stop working. Clubs that allowed it and platforms with access are removed from it. Any other admins get an email.',
			'OPEN changes its name to "Removed organizer", and erases the text and links in its past verification requests. OPEN keeps its OPEN Code, the closed requests without that text, and a record of who acted for it and who closed it.',
			'You can create a new organizer later.'
		]) {
			await expect
				.element(dialog(screen))
				.toHaveAccessibleDescription(expect.stringContaining(text));
		}
		expect(buttons(screen)).toEqual(['Cancel', 'Close organizer']);
		await expect.element(cancel(screen)).toHaveFocus();
		expect(post).not.toHaveBeenCalled();
		expect(refreshSession).not.toHaveBeenCalled();
	});

	it.each(['Cancel', 'Escape'])('changes nothing on %s, and gives focus back', async (way) => {
		const screen = await opened();
		if (way === 'Cancel') await cancel(screen).click();
		else await userEvent.keyboard('{Escape}');
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		await expect.element(opener(screen)).toHaveFocus();
		expect(post).not.toHaveBeenCalled();
		expect(names()).toEqual([ORG, OTHER.name]);
	});

	it('asks who is signed in, closes it once, takes the row away and says so', async () => {
		const screen = await opened();
		await action(screen).click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(refreshSession).toHaveBeenCalledOnce();
		expect(post.mock.calls).toEqual([[CODE]]);
		expect(names()).toEqual([OTHER.name]);
		expect(toast).toHaveBeenCalledExactlyOnceWith(`${ORG} is closed.`);
		expect(loadAccountState).toHaveBeenCalledOnce();
		// Focus is on the section, whose first text is its title.
		await expect.poll(() => document.activeElement?.textContent).toContain('Your organizers');
		expect(document.activeElement).not.toBe(document.body);
		expect(document.activeElement?.tagName).toBe('DIV');
	});

	it('cannot be dismissed or sent again while it is out', async () => {
		let answer!: (outcome: 'closed') => void;
		post.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		const screen = await opened();
		await action(screen).click();
		await expect.element(action(screen)).toHaveAttribute('aria-busy', 'true');
		(action(screen).element() as HTMLElement).click();
		(cancel(screen).element() as HTMLElement).click();
		await userEvent.keyboard('{Escape}');
		await new Promise((resolve) => setTimeout(resolve, 50));
		await expect.element(dialog(screen)).toBeVisible();
		expect(post).toHaveBeenCalledOnce();
		answer('closed');
		await expect.element(dialog(screen)).not.toBeInTheDocument();
	});
});

describe('two-factor', () => {
	const TITLE = 'Turn on two-factor sign-in to close an organizer.';
	const TEXT =
		'Organizer members need two-factor sign-in, because they act for everyone in their events.';

	async function expectPrompt(screen: Screen) {
		await expect.element(dialog(screen).getByText(TITLE, { exact: true })).toBeVisible();
		await expect.element(dialog(screen).getByText(TEXT, { exact: false })).toBeVisible();
		await expect
			.element(dialog(screen).getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
		expect(buttons(screen)).toEqual(['Cancel']);
	}

	it('is asked for in place of the close when the account is known to have none', async () => {
		session.mfaEnrolled = false;
		const screen = await opened();
		await expectPrompt(screen);
		await expect.element(cancel(screen)).toHaveFocus();
		await cancel(screen).click();
		await expect.element(opener(screen)).toHaveFocus();
		expect(post).not.toHaveBeenCalled();
	});

	it('is asked for when the backend says so', async () => {
		const screen = await refusedWith({ kind: 'forbidden', status: 403, code: 'mfa_required' });
		await expectPrompt(screen);
		await expect.poll(() => document.activeElement?.textContent).toContain(TITLE);
	});

	it('shows no error and closes nothing when "Confirm it\'s you" is canceled', async () => {
		post.mockRejectedValue(new ReauthCancelled());
		const screen = await opened();
		await action(screen).click();
		await expect.element(action(screen)).not.toHaveAttribute('aria-busy', 'true');
		await expect.element(dialog(screen)).toBeVisible();
		expect(dialog(screen).getByRole('alert').elements()).toHaveLength(0);
		expect(names()).toEqual([ORG, OTHER.name]);
		expect(toast).not.toHaveBeenCalled();
	});
});

describe('a refusal that another press cannot change', () => {
	const refusal = (code: string) => ({ kind: 'conflict', status: 409, code }) as const;

	it.each([
		['already_verified', `OPEN has verified ${ORG}, so it can't be closed.`],
		[
			'request_open',
			`${ORG} has an open verification request. Withdraw the request first, then close the organizer.`
		],
		['organizer_has_events', `${ORG} has at least one Event, so it can't be closed.`],
		[
			'organizer_owns_application',
			`${ORG} owns a platform, so it can't be closed. Only OPEN can move the platform to another owner.`
		]
	])('says why after %s, with OK only', async (code, text) => {
		const screen = await refusedWith(refusal(code));
		const alert = dialog(screen).getByRole('alert');
		await expect.element(alert.getByText(text, { exact: true })).toBeVisible();
		await expect.element(alert).toHaveFocus();
		expect(buttons(screen)).toEqual(['OK']);
		await dialog(screen).getByRole('button', { name: 'OK' }).click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		await expect.element(opener(screen)).toHaveFocus();
		expect(post).toHaveBeenCalledOnce();
		expect(names()).toEqual([ORG, OTHER.name]);
		// The next one starts fresh.
		await opener(screen).click();
		await expect.element(action(screen)).toBeVisible();
	});

	it('links to the open request', async () => {
		const screen = await refusedWith(refusal('request_open'));
		await expect
			.element(dialog(screen).getByRole('link', { name: 'See the request' }))
			.toHaveAttribute('href', `/organizer/verification/${CODE}`);
	});

	it('says whom to write to about a platform', async () => {
		const screen = await refusedWith(refusal('organizer_owns_application'));
		await expect
			.element(dialog(screen).getByRole('alert'))
			.toHaveTextContent(
				`${ORG} owns a platform, so it can't be closed. Only OPEN can move the platform to another owner. Write to info@openpb.org.`
			);
		await expect
			.element(dialog(screen).getByRole('link', { name: 'info@openpb.org' }))
			.toHaveAttribute('href', 'mailto:info@openpb.org');
	});
});

describe('a failure', () => {
	const NOT_ALLOWED = `You can't close ${ORG} right now. You may not be an admin any more.`;

	it.each<[string, Partial<AppErrorFields>, string]>([
		['a 404', { kind: 'not_found', status: 404, code: 'not_found' }, NOT_ALLOWED],
		['a plain 403', { kind: 'forbidden', status: 403, code: 'forbidden' }, NOT_ALLOWED],
		[
			'no connection',
			{ kind: 'network', status: null, code: 'network' },
			"We can't tell if that worked. Check your connection and try again."
		],
		[
			'a 503',
			{ kind: 'server', status: 503, code: 'internal' },
			"We can't tell if that worked. Something went wrong on our side. Wait a moment, then try again."
		],
		[
			'too many requests',
			{ kind: 'throttled', status: 429, code: 'throttled', retryAfter: 60 },
			'Too many requests. Try again in a minute.'
		],
		[
			'two-factor settings that could not be read',
			{ kind: 'server', status: null, code: 'two_factor_unread', message: 'Made up.' },
			'Made up.'
		],
		[
			'no way to confirm',
			{ kind: 'forbidden', status: 403, code: 'no_way_to_confirm', message: 'Set a password.' },
			'Set a password.'
		]
	])('says so after %s, and can be tried again', async (_, fields, text) => {
		const screen = await refusedWith(fields);
		const alert = dialog(screen).getByRole('alert');
		await expect.element(alert).toHaveTextContent(text);
		await expect.element(alert).toHaveFocus();
		expect(buttons(screen)).toEqual(['Cancel', 'Close organizer']);
		expect(names()).toEqual([ORG, OTHER.name]);
		post.mockResolvedValue('closed');
		await action(screen).click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(names()).toEqual([OTHER.name]);
	});

	it('never says that a close may have worked when it was not sent', async () => {
		refreshSession.mockRejectedValue(
			error({ kind: 'network', status: null, code: 'network', message: "We can't reach it." })
		);
		const screen = await opened();
		await action(screen).click();
		await expect.element(dialog(screen).getByRole('alert')).toHaveTextContent("We can't reach it.");
		expect(post).not.toHaveBeenCalled();
	});

	it('says that it is gone, never that this closed it, when it is not in the list', async () => {
		post.mockResolvedValue('gone');
		const screen = await opened();
		await action(screen).click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(names()).toEqual([OTHER.name]);
		expect(toast).toHaveBeenCalledExactlyOnceWith(
			`${ORG} isn't one of your organizers any more. It was closed, or you were removed from it.`
		);
	});

	it('uses the name that the failure brought', async () => {
		post.mockImplementation(async () => {
			session.organizers = [{ ...UNVERIFIED, name: 'Saltmarsh Paddle Crew' }, OTHER];
			throw error({ kind: 'conflict', status: 409, code: 'organizer_has_events' });
		});
		const screen = await opened();
		await action(screen).click();
		await expect
			.element(dialog(screen).getByRole('alert'))
			.toHaveTextContent("Saltmarsh Paddle Crew has at least one Event, so it can't be closed.");
	});
});

describe('another account', () => {
	it('gets nothing sent when it signed in in another tab', async () => {
		const screen = await opened();
		refreshSession.mockResolvedValue({ status: 'signed_in', email: 'second@example.com' });
		await action(screen).click();
		await vi.waitFor(() => expect(refreshSession).toHaveBeenCalledOnce());
		await expect.element(action(screen)).not.toHaveAttribute('aria-busy', 'true');
		expect(post).not.toHaveBeenCalled();
		expect(toast).not.toHaveBeenCalled();
	});

	it.each(['closed', 'gone'] as const)(
		'loses no membership and gets no toast when it signed in here before "%s" came',
		async (outcome) => {
			let answer!: (outcome: 'closed' | 'gone') => void;
			post.mockReturnValue(new Promise((resolve) => (answer = resolve)));
			const screen = await opened();
			await action(screen).click();
			await vi.waitFor(() => expect(post).toHaveBeenCalledOnce());
			session.apply({ status: 'signed_in', email: 'second@example.com' });
			session.organizers = [UNVERIFIED, OTHER];
			answer(outcome);
			await expect.element(dialog(screen)).not.toBeInTheDocument();
			await new Promise((resolve) => setTimeout(resolve, 50));
			expect(names()).toEqual([ORG, OTHER.name]);
			expect(toast).not.toHaveBeenCalled();
			expect(loadAccountState).not.toHaveBeenCalled();
		}
	);
});

it('has no description left, and names none that is gone, once it only says why not', async () => {
	/** What the ids of the description give: nothing when each is there and empty. */
	const described = (screen: Screen) =>
		(dialog(screen).element().getAttribute('aria-describedby') ?? '')
			.split(' ')
			.filter(Boolean)
			.map((id) => document.getElementById(id)?.textContent?.trim() ?? 'not there')
			.filter(Boolean);

	for (const [status, code, button] of [
		[409, 'organizer_has_events', 'OK'],
		[403, 'mfa_required', 'Cancel']
	] as const) {
		const screen = await refusedWith({ kind: 'conflict', status, code });
		await vi.waitFor(() => expect(buttons(screen)).toEqual([button]));
		expect(described(screen)).toEqual([]);
		await screen.unmount();
	}
	session.mfaEnrolled = false;
	expect(described(await opened())).toEqual([]);
});
