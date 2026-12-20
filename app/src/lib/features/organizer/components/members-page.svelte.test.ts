/** The Members page (frontend#517). Made-up organizers, players and addresses only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { goto } from '$app/navigation';
import { AGREEMENTS_REQUIRED_MESSAGE, AppError, type AppErrorFields } from '#lib/api/index.js';
import {
	ReauthCancelled,
	agreements,
	loadAccountState,
	session,
	type OrganizerMembership
} from '#lib/features/auth/index.js';
import * as services from '../services.js';
import type { OrganizerMember } from '../services.js';
import MembersPage from './members-page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
// The services have their own tests against the mock API. Here they are stand-ins.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listMembers: vi.fn(),
	inviteMember: vi.fn(),
	changeMemberRole: vi.fn(),
	removeMember: vi.fn(),
	readMemberships: vi.fn()
}));
vi.mock('#lib/features/auth/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/auth/index.js')>()),
	loadAccountState: vi.fn(async () => {})
}));
const list = vi.mocked(services.listMembers);
const invite = vi.mocked(services.inviteMember);
const change = vi.mocked(services.changeMemberRole);
const remove = vi.mocked(services.removeMember);
const memberships = vi.mocked(services.readMemberships);

const CODE = 'G-QH5D-9VLM';
const ORG = 'Saltmarsh Open Play';
const ADMIN: OrganizerMembership = {
	organizer: CODE,
	name: ORG,
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const OTHER = { ...ADMIN, organizer: 'G-ZZZZ-0001', name: 'Fenwick Ladder' };

const member = (
	player: string | null,
	display_name: string | null,
	rest: Partial<OrganizerMember> = {}
): OrganizerMember => ({ player, display_name, role: 'match_manager', you: false, ...rest });
const ME = member('P-ME00-0001', 'Marit Holloway', { role: 'admin', you: true });
const BOSS = member('P-BOSS-0002', 'Ottoline Reed', { role: 'admin' });
const CORIN = member('P-CORN-0003', 'Corin Ashby');
const NAMELESS = member('P-NONE-0004', null);
const NOBODY = member(null, null);

const INVITED =
	'If this address can be invited, an email with a link is on its way. The link works once and for 7 days. The person accepts while signed in to OPEN with that address.';
const TRIAL = { confirmed_matches: 3, matches_required: 25, earliest_end: '2027-01-10' };
const IN_TRIAL = `${ORG} is in its trial. Until it ends, members can't settle disputes for it, or add, correct or void a match one by one. Once it ends, they can, for matches recorded after it.`;
const AFTER_TRIAL =
	'Every new organizer starts with a trial. Settling disputes, and adding, correcting or voiding a match one by one, start after it, for matches recorded after it.';
const LAST_ADMIN = `${ORG} must keep an admin with two-factor sign-in. A new member who is still waiting doesn't count. Make another member with two-factor sign-in an admin first.`;

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'Something went wrong on our side.',
		fields: {},
		...fields
	});
const notFound = () => error({ kind: 'not_found', status: 404, code: 'not_found', message: 'x' });
const offline = () =>
	error({ kind: 'network', status: null, code: 'network_error', message: "Can't reach it." });
const mfaRequired = () => error({ kind: 'forbidden', status: 403, code: 'mfa_required' });
const conflict = (code: string) => error({ kind: 'conflict', status: 409, code });
const throttled = () =>
	error({ kind: 'throttled', status: 429, code: 'throttled', message: 'x', retryAfter: 60 });

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((yes, no) => ([resolve, reject] = [yes, no]));
	return { promise, resolve, reject };
}

type Screen = Awaited<ReturnType<typeof render>>;
type Locator = ReturnType<Screen['getByRole']>;
const none = (locator: Locator) => expect.element(locator).not.toBeInTheDocument();
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const focused = () => document.activeElement?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const focusSays = (text: string) => vi.waitFor(() => expect(focused()).toBe(text));
const press = (locator: Locator) => (locator.element() as HTMLElement).click();

const rows = (screen: Screen) => screen.getByTestId('member');
const texts = (screen: Screen) =>
	rows(screen)
		.elements()
		.map((item) => (item as HTMLElement).innerText.replace(/\s+/g, ' ').trim());
const email = (screen: Screen) => screen.getByRole('textbox', { name: 'Email' });
const send = (screen: Screen) => screen.getByRole('button', { name: 'Send invite' });
const button = (screen: Screen, name: string) => screen.getByRole('button', { name, exact: true });
const dialog = (screen: Screen) => screen.getByRole('alertdialog');
const inDialog = (screen: Screen, name: string) =>
	dialog(screen).getByRole('button', { name, exact: true });

const open = () => render(MembersPage, { code: CODE });
async function ready() {
	const screen = await open();
	await expect.element(rows(screen).first()).toBeVisible();
	return screen;
}
async function asked(name: string) {
	const screen = await ready();
	await button(screen, name).click();
	await expect.element(dialog(screen)).toBeVisible();
	return screen;
}
async function confirmed(name: string) {
	const screen = await asked(name);
	await inDialog(screen, name.split(',')[0]).click();
	return screen;
}
async function sent(address = 'new@example.com') {
	const screen = await ready();
	await email(screen).fill(address);
	await send(screen).click();
	return screen;
}

beforeEach(() => {
	vi.resetAllMocks();
	list.mockResolvedValue([ME, BOSS, CORIN, NAMELESS, NOBODY]);
	invite.mockResolvedValue();
	change.mockImplementation(async (_, player, role) => ({
		...[ME, BOSS, CORIN, NAMELESS].find((row) => row.player === player)!,
		role
	}));
	remove.mockResolvedValue();
	memberships.mockResolvedValue([ADMIN]);
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [ADMIN];
	session.mfaEnrolled = true;
});
afterEach(() => {
	agreements.reset();
	session.reset();
});

describe('the page', () => {
	it('has its title, its h1, its trail and the organizer', async () => {
		const screen = await ready();
		await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Members');
		expect(document.title).toBe('Members · OPEN Pickleball');
		await expect.element(screen.getByText(ORG, { exact: true })).toBeVisible();
		await expect
			.element(
				screen
					.getByRole('navigation', { name: 'Breadcrumb' })
					.getByRole('link', { name: 'Organize' })
			)
			.toHaveAttribute('href', '/organizer');
		expect(list.mock.calls.map(([code]) => code)).toEqual([CODE]);
	});

	it("shows each member in the backend's order, one with no name or player in words", async () => {
		const screen = await ready();
		expect(texts(screen)).toEqual([
			'Marit Holloway You Admin P-ME00-0001 Make match manager Leave',
			'Ottoline Reed Admin P-BOSS-0002 Make match manager Remove',
			'Corin Ashby Match manager P-CORN-0003 Make admin Remove',
			'No name to show Match manager P-NONE-0004 Make admin Remove',
			"No player profile Match manager This member has no player profile yet, so you can't change their role or remove them here."
		]);
	});

	it('says why you have no actions when you have no player yourself', async () => {
		list.mockResolvedValue([member(null, null, { role: 'admin', you: true })]);
		const screen = await ready();
		expect(texts(screen)).toEqual([
			"No player profile You Admin You have no player profile yet, so you can't change your role or leave here."
		]);
	});

	it('says what each role may do, and what a new member waits for', async () => {
		const screen = await ready();
		for (const text of [
			`A match manager adds Events, records matches and settles disputes for ${ORG}.`,
			`An admin does all of that, and also manages the members, the platforms and the application to OPEN for ${ORG}.`,
			'Both roles need two-factor sign-in.',
			`A new member of ${ORG} waits for a while before they can record matches that count or manage anything. OPEN sets the time.`
		]) {
			await expect.element(screen.getByText(text)).toBeVisible();
		}
	});

	it('says what starts once OPEN verifies the organizer, and nothing about a wait', async () => {
		session.organizers = [{ ...ADMIN, verified: false }];
		const screen = await ready();
		for (const text of [
			`An admin manages the members and the application to OPEN for ${ORG}.`,
			`Once OPEN verifies ${ORG}, admins and match managers can add Events and upload results files, and admins can give platforms access.`,
			AFTER_TRIAL
		]) {
			await expect.element(screen.getByText(text)).toBeVisible();
		}
		expect(screen.container.textContent).not.toContain('waits for a while');
		expect(screen.container.textContent).not.toContain('A match manager adds Events');
	});

	it('says what waits for the end of the trial, and only in the trial', async () => {
		session.organizers = [{ ...ADMIN, in_trial: true, trial: TRIAL }];
		const screen = await ready();
		for (const text of [
			`A match manager adds Events and uploads results files for ${ORG}.`,
			`An admin does all of that, and also manages the members, the platforms and the application to OPEN for ${ORG}.`,
			IN_TRIAL,
			`A new member of ${ORG} waits for a while before they can do anything for it. OPEN sets the time. During the trial, a match counts once a player on each team confirms it, or an OPEN moderator releases it.`
		]) {
			await expect.element(screen.getByText(text)).toBeVisible();
		}
		session.organizers = [ADMIN];
		await none(screen.getByText(IN_TRIAL));
		await expect
			.element(screen.getByText('records matches and settles disputes', { exact: false }))
			.toBeVisible();
	});

	it('shows that it is loading, and nothing else', async () => {
		list.mockReturnValue(new Promise(() => {}));
		const screen = await open();
		await expect.element(screen.getByRole('status')).toMatchTextContent('Loading the members…');
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});

	it('keeps focus in the content when a failed load is tried again', async () => {
		const second = deferred<OrganizerMember[]>();
		list.mockRejectedValueOnce(offline()).mockReturnValueOnce(second.promise);
		const screen = await open();
		await expect
			.element(screen.getByRole('alert'))
			.toMatchTextContent(
				"We can't load these members right now. Check your connection and try again."
			);
		(button(screen, 'Try again').element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		const inContent = () =>
			document.activeElement !== document.body && screen.container.contains(document.activeElement);
		await vi.waitFor(() => expect(inContent()).toBe(true));
		second.resolve([ME]);
		await expect.element(rows(screen)).toBeVisible();
		expect(inContent()).toBe(true);
	});

	it('says that the members cannot be shown on a 404, and that a new member may wait', async () => {
		list.mockRejectedValue(notFound());
		const screen = await open();
		await expect
			.element(screen.getByRole('alert'))
			.toMatchTextContent(
				`We can't show you the members of ${ORG}. If you joined lately, you may have to wait before you can see them.`
			);
	});

	it('points to the updated terms while the agreements hold the account', async () => {
		agreements.status = 'held';
		list.mockRejectedValue(error({ kind: 'forbidden', status: 403, code: 'agreements_required' }));
		const screen = await open();
		await expect.element(screen.getByRole('alert')).toMatchTextContent(AGREEMENTS_REQUIRED_MESSAGE);
	});

	it('stays as it was when a later read of the memberships fails', async () => {
		const screen = await ready();
		await email(screen).fill('new@example.com');
		session.organizersFailed = true;
		session.organizers = [];
		await settle();
		await expect.element(email(screen)).toHaveValue('new@example.com');
		expect(list).toHaveBeenCalledOnce();
	});
});

describe('who gets the list', () => {
	it('tells a match manager that an admin manages it, and does not ask for it', async () => {
		session.organizers = [{ ...ADMIN, role: 'match_manager' }];
		const screen = await open();
		await expect.element(screen.getByText(`An admin of ${ORG} manages its members.`)).toBeVisible();
		await settle();
		expect(list).not.toHaveBeenCalled();
		await none(send(screen));
	});

	it('asks for two-factor in place of everything, and reads nothing', async () => {
		session.mfaEnrolled = false;
		const screen = await open();
		await expect
			.element(screen.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
		await none(send(screen));
		expect(list).not.toHaveBeenCalled();
	});

	it('asks for two-factor when a call says mfa_required, with focus in the content', async () => {
		invite.mockRejectedValue(mfaRequired());
		const inviting = await sent();
		await vi.waitFor(() => expect(focused()).toContain('Set up two-factor'));
		await none(send(inviting));
		inviting.unmount();

		remove.mockRejectedValue(mfaRequired());
		const removing = await confirmed('Remove, Corin Ashby');
		await none(dialog(removing));
		await vi.waitFor(() => expect(focused()).toContain('Set up two-factor'));
	});
});

describe('an invite', () => {
	it('goes to the address as a match manager, and the fixed message gets focus', async () => {
		const screen = await sent('  New@Example.com ');
		await focusSays(INVITED);
		expect(invite.mock.calls).toEqual([[CODE, 'new@example.com', 'match_manager']]);
		await expect.element(email(screen)).toHaveValue('');
		expect(list).toHaveBeenCalledOnce();
		expect(screen.container.textContent).not.toContain('new@example.com');
	});

	it('goes as an admin when that is picked, then starts over as a match manager', async () => {
		const screen = await ready();
		await email(screen).fill('new@example.com');
		await screen.getByRole('radio', { name: 'Admin' }).click();
		await send(screen).click();
		await focusSays(INVITED);
		expect(invite.mock.calls).toEqual([[CODE, 'new@example.com', 'admin']]);
		await expect.element(screen.getByRole('radio', { name: 'Match manager' })).toBeChecked();
	});

	it('says the same each time, and each time anew', async () => {
		const screen = await sent('one@example.com');
		await focusSays(INVITED);
		const before = document.activeElement;
		await email(screen).fill('two@example.com');
		await send(screen).click();
		await vi.waitFor(() => expect(document.activeElement).not.toBe(email(screen).element()));
		await focusSays(INVITED);
		expect(document.activeElement).not.toBe(before);
	});

	it.each([
		['an empty address', '   ', 'Enter an email address.'],
		['a malformed one', 'nobody', 'Enter a valid email address.']
	])('refuses %s without a call', async (_, address, text) => {
		const screen = await sent(address);
		await expect.element(email(screen)).toHaveAccessibleDescription(text);
		await expect.element(email(screen)).toHaveFocus();
		expect(invite).not.toHaveBeenCalled();
	});

	it('cannot be sent again while it is out, and no confirm can open', async () => {
		const answer = deferred<void>();
		invite.mockReturnValue(answer.promise);
		const screen = await sent();
		await expect.element(send(screen)).toHaveAttribute('aria-busy', 'true');
		press(send(screen));
		(email(screen).element() as HTMLInputElement).form?.requestSubmit();
		press(button(screen, 'Remove, Corin Ashby'));
		await settle();
		expect(invite).toHaveBeenCalledOnce();
		expect(dialog(screen).elements()).toHaveLength(0);
		answer.resolve();
		await focusSays(INVITED);
	});

	it('keeps what was typed, with no error, when the two-factor prompt is cancelled', async () => {
		invite.mockRejectedValue(new ReauthCancelled());
		const screen = await sent();
		await expect.element(send(screen)).toHaveAttribute('aria-busy', 'false');
		await expect.element(email(screen)).toHaveValue('new@example.com');
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
	});

	it('shows a 422 on the field, and keeps what was typed', async () => {
		invite.mockRejectedValue(
			error({ kind: 'validation', status: 422, code: 'validation_error', fields: { email: ['x'] } })
		);
		const screen = await sent();
		await expect.element(email(screen)).toHaveAccessibleDescription('Enter a valid email address.');
		await expect.element(email(screen)).toHaveFocus();
		await expect.element(email(screen)).toHaveValue('new@example.com');
	});

	it.each([
		[
			'too many open invites',
			() => conflict('open_invites_limit'),
			`${ORG} has too many open invites. Wait until some are accepted or run out, then try again.`
		],
		['a limit', throttled, 'Too many requests. Try again in a minute.'],
		[
			'a 404',
			notFound,
			`You can't invite anyone for ${ORG} right now. You may not be an admin any more. If you became one lately, you may have to wait.`
		],
		['a lost connection', offline, "Can't reach it."],
		['another failure', () => error({}), 'Something went wrong on our side.']
	])('says why after %s, with focus, and keeps what was typed', async (_, cause, text) => {
		invite.mockRejectedValue(cause());
		const screen = await sent();
		await focusSays(text);
		await expect.element(email(screen)).toHaveValue('new@example.com');
	});
});

describe('a role change', () => {
	it('says what an admin may do, then shows the new role where the backend lists it', async () => {
		const screen = await asked('Make admin, Corin Ashby');
		expect(dialog(screen).element().textContent?.replace(/\s+/g, ' ')).toContain(
			`Make Corin Ashby an admin? Corin Ashby can then manage the members, the platforms and the application to OPEN for ${ORG}, as well as add Events, record matches and settle disputes.`
		);
		await inDialog(screen, 'Make admin').click();
		await focusSays(`Corin Ashby is now an admin of ${ORG}.`);
		expect(change.mock.calls).toEqual([[CODE, 'P-CORN-0003', 'admin']]);
		await none(dialog(screen));
		expect(texts(screen).map((text) => text.split(' P-')[0])).toEqual([
			'Ottoline Reed Admin',
			'Corin Ashby Admin',
			'Marit Holloway You Admin',
			'No name to show Match manager',
			expect.stringContaining('No player profile')
		]);
	});

	it('says what an admin loses, and that their invites stop working', async () => {
		const screen = await asked('Make match manager, Ottoline Reed');
		expect(dialog(screen).element().textContent?.replace(/\s+/g, ' ')).toContain(
			`Make Ottoline Reed a match manager? Ottoline Reed can still add Events, record matches and settle disputes for ${ORG}, but can't manage its members or platforms any more. Invites they sent stop working.`
		);
	});

	it.each([
		[
			'Make admin, Corin Ashby',
			`Corin Ashby can then manage the members and the application to OPEN for ${ORG}. Once OPEN verifies ${ORG}, they can also give platforms access, add Events and upload results files. ${AFTER_TRIAL}`
		],
		[
			'Make match manager, Ottoline Reed',
			`Ottoline Reed can't manage the members of ${ORG} or its application to OPEN any more. Once OPEN verifies ${ORG}, they can add Events and upload results files. ${AFTER_TRIAL} Invites they sent stop working.`
		],
		[
			'Make match manager, Marit Holloway',
			`You can't manage the members of ${ORG} or its application to OPEN any more. Once OPEN verifies ${ORG}, you can add Events and upload results files. ${AFTER_TRIAL} Invites you sent stop working. Only another admin can undo this.`
		]
	])('promises nothing that waits for verification (%s)', async (name, text) => {
		session.organizers = [{ ...ADMIN, verified: false }];
		const screen = await asked(name);
		expect(dialog(screen).element().textContent?.replace(/\s+/g, ' ')).toContain(text);
	});

	it.each([
		[
			'Make admin, Corin Ashby',
			`Corin Ashby can then manage the members, the platforms and the application to OPEN for ${ORG}, as well as add Events and upload results files. ${IN_TRIAL}`
		],
		[
			'Make match manager, Ottoline Reed',
			`Ottoline Reed can still add Events and upload results files for ${ORG}, but can't manage its members or platforms any more. ${IN_TRIAL} Invites they sent stop working.`
		],
		[
			'Make match manager, Marit Holloway',
			`You can still add Events and upload results files for ${ORG}, but can't manage its members or platforms any more. ${IN_TRIAL} Invites you sent stop working. Only another admin can undo this.`
		]
	])('says what waits for the end of the trial (%s)', async (name, text) => {
		session.organizers = [{ ...ADMIN, in_trial: true, trial: TRIAL }];
		const screen = await asked(name);
		expect(dialog(screen).element().textContent?.replace(/\s+/g, ' ')).toContain(text);
	});

	it('of your own says that only another admin can undo it, and leaves the manager view', async () => {
		change.mockImplementation(async () => {
			session.organizers = [{ ...ADMIN, role: 'match_manager' }];
			return { ...ME, role: 'match_manager' };
		});
		const screen = await asked('Make match manager, Marit Holloway');
		const text = dialog(screen).element().textContent;
		expect(text).toContain('Give up your admin role?');
		expect(text).toContain('Invites you sent stop working.');
		expect(text).toContain('Only another admin can undo this.');
		await inDialog(screen, 'Make match manager').click();
		await focusSays(`You are now a match manager of ${ORG}.`);
		await expect.element(screen.getByText(`An admin of ${ORG} manages its members.`)).toBeVisible();
		expect(rows(screen).elements()).toHaveLength(0);
		expect(list).toHaveBeenCalledOnce();
	});

	it('counts a lost answer about your own role as done when the membership says so', async () => {
		change.mockRejectedValue(notFound());
		memberships.mockResolvedValue([{ ...ADMIN, role: 'match_manager' }]);
		const screen = await confirmed('Make match manager, Marit Holloway');
		await focusSays(`You are now a match manager of ${ORG}.`);
		await none(dialog(screen));
		expect(session.organizers?.[0].role).toBe('match_manager');
	});

	it.each([
		['last_admin', 'Make match manager, Ottoline Reed', LAST_ADMIN],
		[
			'admin_account_refused',
			'Make admin, Corin Ashby',
			"Corin Ashby can't be an admin yet. They need an active account with a verified email address."
		]
	])('says what to do after a 409 %s, in the dialog', async (code, name, text) => {
		change.mockRejectedValue(conflict(code));
		const screen = await confirmed(name);
		await expect.element(dialog(screen).getByRole('alert')).toMatchTextContent(text);
	});

	it('says that the member is gone after a 404 when the list has them no more', async () => {
		change.mockRejectedValue(notFound());
		const screen = await ready();
		list.mockResolvedValue([ME, BOSS]);
		await button(screen, 'Make admin, Corin Ashby').click();
		await inDialog(screen, 'Make admin').click();
		await focusSays(`Corin Ashby is no longer a member of ${ORG}.`);
		expect(rows(screen).elements()).toHaveLength(2);
	});
});

describe('a removal', () => {
	it('says what it changes, then takes the row out, with focus on the message', async () => {
		const screen = await asked('Remove, Corin Ashby');
		expect(dialog(screen).element().textContent?.replace(/\s+/g, ' ')).toContain(
			`Remove Corin Ashby from ${ORG}? Corin Ashby can't do anything for ${ORG} any more. Matches already recorded stay. They can only come back with a new invite.`
		);
		expect(dialog(screen).element().textContent).not.toContain('Invites they sent');
		await inDialog(screen, 'Remove').click();
		await focusSays(`Corin Ashby is no longer a member of ${ORG}.`);
		expect(remove.mock.calls).toEqual([[CODE, 'P-CORN-0003']]);
		expect(texts(screen).join(' ')).not.toContain('Corin Ashby');
	});

	it('of an admin says that their invites stop working', async () => {
		const screen = await asked('Remove, Ottoline Reed');
		expect(dialog(screen).element().textContent).toContain('Invites they sent stop working.');
	});

	it.each(['Cancel', 'Escape'])('changes nothing on %s, and gives focus back', async (way) => {
		const screen = await asked('Remove, Corin Ashby');
		if (way === 'Cancel') await inDialog(screen, 'Cancel').click();
		else await userEvent.keyboard('{Escape}');
		await none(dialog(screen));
		await expect.element(button(screen, 'Remove, Corin Ashby')).toHaveFocus();
		expect(remove).not.toHaveBeenCalled();
	});

	it('cannot close or be sent again while it is out', async () => {
		const answer = deferred<void>();
		remove.mockReturnValue(answer.promise);
		const screen = await confirmed('Remove, Corin Ashby');
		await expect.element(inDialog(screen, 'Remove')).toHaveAttribute('aria-busy', 'true');
		press(inDialog(screen, 'Remove'));
		press(inDialog(screen, 'Cancel'));
		await userEvent.keyboard('{Escape}');
		await settle();
		await expect.element(dialog(screen)).toBeVisible();
		expect(remove).toHaveBeenCalledOnce();
		answer.resolve();
		await none(dialog(screen));
	});

	it('stays open with no error when the two-factor prompt is cancelled', async () => {
		remove.mockRejectedValue(new ReauthCancelled());
		const screen = await confirmed('Remove, Corin Ashby');
		await expect.element(inDialog(screen, 'Remove')).toHaveAttribute('aria-busy', 'false');
		await expect.element(dialog(screen)).toBeVisible();
		expect(dialog(screen).getByRole('alert').elements()).toHaveLength(0);
	});

	it('counts as done after a 404 when the list has the member no more', async () => {
		remove.mockRejectedValue(notFound());
		const screen = await ready();
		list.mockResolvedValue([ME, BOSS]);
		await button(screen, 'Remove, Corin Ashby').click();
		await inDialog(screen, 'Remove').click();
		await focusSays(`Corin Ashby is no longer a member of ${ORG}.`);
		expect(rows(screen).elements()).toHaveLength(2);
	});

	it.each([
		['the member is still there', async () => [ME, CORIN]],
		['the list gives a 404 too', async () => Promise.reject(notFound())]
	])('gives the reason in the dialog after a 404 when %s', async (_, answer) => {
		remove.mockRejectedValue(notFound());
		const screen = await ready();
		list.mockImplementation(answer);
		await button(screen, 'Remove, Corin Ashby').click();
		await inDialog(screen, 'Remove').click();
		await expect
			.element(dialog(screen).getByRole('alert'))
			.toMatchTextContent(
				`You can't change Corin Ashby's membership right now. You may not be an admin of ${ORG} any more. If you became one lately, you may have to wait.`
			);
	});

	it('gives the reason in the dialog when the connection is lost', async () => {
		remove.mockRejectedValue(offline());
		const screen = await confirmed('Remove, Corin Ashby');
		await expect.element(dialog(screen).getByRole('alert')).toMatchTextContent("Can't reach it.");
	});
});

describe('leaving', () => {
	it.each([
		['Events with another organizer', [ADMIN, OTHER], '/organizer'],
		['Home with none', [ADMIN], '/']
	])('goes to %s first, then reads the memberships', async (_, own, path) => {
		session.organizers = own;
		const order: string[] = [];
		vi.mocked(goto).mockImplementation(async () => void order.push('goto'));
		vi.mocked(loadAccountState).mockImplementation(async () => void order.push('memberships'));
		const screen = await asked('Leave, Marit Holloway');
		const text = dialog(screen).element().textContent?.replace(/\s+/g, ' ');
		expect(text).toContain(
			`Leave ${ORG}? You can't do anything for ${ORG} any more. Invites you sent stop working. Matches already recorded stay. Only another admin can undo this, with a new invite.`
		);
		await inDialog(screen, 'Leave').click();
		await vi.waitFor(() => expect(order).toEqual(['goto', 'memberships']));
		expect(vi.mocked(goto).mock.calls[0][0]).toBe(path);
		expect(toast).toHaveBeenCalledExactlyOnceWith(`You left ${ORG}.`);
	});

	it('says so after a 409 last_admin, and stays', async () => {
		remove.mockRejectedValue(conflict('last_admin'));
		const screen = await confirmed('Leave, Marit Holloway');
		await expect.element(dialog(screen).getByRole('alert')).toMatchTextContent(LAST_ADMIN);
		expect(goto).not.toHaveBeenCalled();
	});

	it('counts as done after a 404 when the membership is gone', async () => {
		remove.mockRejectedValue(notFound());
		memberships.mockResolvedValue([]);
		await confirmed('Leave, Marit Holloway');
		await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
		expect(list).toHaveBeenCalledOnce();
	});
});

describe('answers that come late', () => {
	it('do nothing for a page that is gone', async () => {
		const answer = deferred<void>();
		remove.mockReturnValue(answer.promise);
		const screen = await confirmed('Leave, Marit Holloway');
		screen.unmount();
		answer.resolve();
		await settle();
		expect(goto).not.toHaveBeenCalled();
		expect(toast).not.toHaveBeenCalled();
	});

	it('of an older read never overwrite a change', async () => {
		const screen = await ready();
		const slow = deferred<OrganizerMember[]>();
		list.mockReturnValueOnce(slow.promise).mockResolvedValue([ME, BOSS]);
		session.mfaEnrolled = false;
		await none(send(screen));
		session.mfaEnrolled = true;
		await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
		session.mfaEnrolled = false;
		await settle();
		session.mfaEnrolled = true;
		await expect.element(rows(screen).first()).toBeVisible();
		slow.resolve([ME, BOSS, CORIN]);
		await settle();
		expect(rows(screen).elements()).toHaveLength(2);
	});
});
