/** The Platforms page (frontend#519). Made-up organizers and platforms only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { AGREEMENTS_REQUIRED_MESSAGE, AppError, type AppErrorFields } from '#lib/api/index.js';
import {
	ReauthCancelled,
	agreements,
	session,
	type OrganizerMembership
} from '#lib/features/auth/index.js';
import * as services from '../services.js';
import type { OrganizerPlatform } from '../services.js';
import PlatformsPage from './platforms-page.svelte';

// The services have their own tests against the mock API. Here they are stand-ins.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listOrganizerPlatforms: vi.fn(),
	grantPlatform: vi.fn(),
	removePlatformGrant: vi.fn()
}));
const list = vi.mocked(services.listOrganizerPlatforms);
const grant = vi.mocked(services.grantPlatform);
const remove = vi.mocked(services.removePlatformGrant);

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

const row = (
	application: string,
	name: string,
	rest: Partial<OrganizerPlatform> = {}
): OrganizerPlatform => ({
	application,
	name,
	relation: 'grant',
	status: 'active',
	granted_at: '2026-05-11T12:00:00Z',
	...rest
});
const OWNED = row('b-own', 'Saltmarsh Sign-ups', { relation: 'owner', granted_at: null });
const WREN = row('d-wren', 'Bracketwren');
const QUILL = row('m-quill', 'Quillcourt Leagues', { status: 'suspended' });
const PLANNER = row('f-planner', 'Paddle Planner', { granted_at: '2026-12-13T12:00:00Z' });

const CONFIRM_TEXT = `Bracketwren can't send or change matches for ${ORG} any more. Matches already recorded stay. It can only act for ${ORG} again if an admin grants it again.`;
const REMOVED = `Bracketwren no longer has access for ${ORG}.`;
const GRANTED = `Paddle Planner now has access for ${ORG}.`;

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
const throttled = () =>
	error({ kind: 'throttled', status: 429, code: 'throttled', message: 'x', retryAfter: 60 });
const refusedId = () =>
	error({
		kind: 'validation',
		status: 422,
		code: 'validation_error',
		fields: { application: ['Backend text.'] }
	});
const alreadyGranted = () => error({ kind: 'conflict', status: 409, code: 'already_granted' });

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
const press = (locator: Locator) => (locator.element() as HTMLElement).click();

const rows = (screen: Screen) => screen.getByTestId('platform');
const names = (screen: Screen) =>
	rows(screen)
		.elements()
		.map((item) => item.querySelector('[data-slot="item-title"]')?.textContent);
const field = (screen: Screen) => screen.getByRole('textbox', { name: 'Client ID' });
const submit = (screen: Screen) => screen.getByRole('button', { name: 'Grant access' });
const removeButton = (screen: Screen, name = 'Bracketwren') =>
	screen.getByRole('button', { name: `Remove access for ${name}`, exact: true });
const dialog = (screen: Screen) => screen.getByRole('alertdialog');
const confirm = (screen: Screen) =>
	dialog(screen).getByRole('button', { name: 'Remove access', exact: true });
const cancel = (screen: Screen) => dialog(screen).getByRole('button', { name: 'Cancel' });
const tryAgain = (screen: Screen) => screen.getByRole('button', { name: 'Try again' });

const open = () => render(PlatformsPage, { code: CODE });
async function ready() {
	const screen = await open();
	await expect.element(rows(screen).first()).toBeVisible();
	return screen;
}
async function sent(id = 'f-planner') {
	const screen = await ready();
	await field(screen).fill(id);
	await submit(screen).click();
	return screen;
}
async function asked(name?: string) {
	const screen = await ready();
	await removeButton(screen, name).click();
	await expect.element(dialog(screen)).toBeVisible();
	return screen;
}

beforeEach(() => {
	vi.resetAllMocks();
	list.mockResolvedValue([OWNED, WREN, QUILL]);
	grant.mockResolvedValue(PLANNER);
	remove.mockResolvedValue();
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
		await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Platforms');
		expect(document.title).toBe('Platforms · OPEN Pickleball');
		await expect.element(screen.getByText(ORG, { exact: true })).toBeVisible();
		const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
		await expect
			.element(trail.getByRole('link', { name: 'Organize' }))
			.toHaveAttribute('href', '/organizer');
		expect(list.mock.calls.map(([code]) => code)).toEqual([CODE]);
	});
});

describe('the list', () => {
	it("shows each platform in the backend's order, with its ID, relation and status", async () => {
		list.mockResolvedValue([
			OWNED,
			WREN,
			row('e-dovetail', 'Dovetail Draws', { status: 'pending' }),
			QUILL,
			row('z-fen', 'Old Fen Scoring', { status: 'revoked' })
		]);
		const screen = await ready();
		const text = rows(screen)
			.elements()
			.map((item) => (item as HTMLElement).innerText.replace(/\s+/g, ' ').trim());
		expect(text).toEqual([
			`Saltmarsh Sign-ups Approved Owned by ${ORG} Client ID: b-own`,
			'Bracketwren Approved Granted 11 May 2026 Client ID: d-wren Remove access for Bracketwren',
			"Dovetail Draws Not approved yet It can't send matches, because OPEN hasn't approved it. Granted 11 May 2026 Client ID: e-dovetail Remove access for Dovetail Draws",
			"Quillcourt Leagues Suspended It can't send matches, because OPEN suspended it. Granted 11 May 2026 Client ID: m-quill Remove access for Quillcourt Leagues",
			"Old Fen Scoring Revoked It can't send matches, because OPEN took its approval away for good. Granted 11 May 2026 Client ID: z-fen Remove access for Old Fen Scoring"
		]);
	});

	it('shows a platform that is owned and granted twice, with one way to remove the grant', async () => {
		list.mockResolvedValue([OWNED, { ...OWNED, relation: 'grant', granted_at: WREN.granted_at }]);
		const screen = await ready();
		expect(rows(screen).elements()).toHaveLength(2);
		expect(removeButton(screen, 'Saltmarsh Sign-ups').elements()).toHaveLength(1);
	});

	it('shows a platform with a status it does not know, without one', async () => {
		list.mockResolvedValue([{ ...WREN, status: 'paused' as OrganizerPlatform['status'] }]);
		const screen = await ready();
		expect(names(screen)).toEqual(['Bracketwren']);
		expect(screen.container.querySelector('[data-slot="badge"]')).toBeNull();
		expect(screen.container.textContent).not.toContain('paused');
	});

	it('says so when there is none, and what would show', async () => {
		list.mockResolvedValue([]);
		const screen = await open();
		await expect.element(screen.getByText(`No platform has access for ${ORG}.`)).toBeVisible();
		await expect
			.element(
				screen.getByText(
					`A platform shows here when an admin grants it access, or when ${ORG} owns it.`
				)
			)
			.toBeVisible();
		await expect.element(submit(screen)).toBeVisible();
	});

	it('shows that it is loading, and nothing else', async () => {
		list.mockReturnValue(new Promise(() => {}));
		const screen = await open();
		await expect.element(screen.getByRole('status')).toMatchTextContent('Loading the platforms…');
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});

	it('keeps focus in the content when a failed load is tried again', async () => {
		const second = deferred<OrganizerPlatform[]>();
		list.mockRejectedValueOnce(offline()).mockReturnValueOnce(second.promise);
		const screen = await open();
		await expect
			.element(screen.getByRole('alert'))
			.toMatchTextContent(
				"We can't load these platforms right now. Check your connection and try again."
			);
		await none(submit(screen));
		(tryAgain(screen).element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		const inContent = () =>
			document.activeElement !== document.body && screen.container.contains(document.activeElement);
		await vi.waitFor(() => expect(inContent()).toBe(true));
		await none(tryAgain(screen));
		second.resolve([WREN]);
		await expect.element(rows(screen)).toBeVisible();
		expect(inContent()).toBe(true);
	});

	it('says that the platforms cannot be shown on a 404, and that a new member may wait', async () => {
		list.mockRejectedValue(notFound());
		const screen = await open();
		await expect
			.element(screen.getByRole('alert'))
			.toMatchTextContent(
				`We can't show you the platforms of ${ORG}. If you joined lately, you may have to wait before you can see them.`
			);
		await expect.element(tryAgain(screen)).toBeVisible();
	});

	it('points to the updated terms while the agreements hold the account', async () => {
		agreements.status = 'held';
		list.mockRejectedValue(error({ kind: 'forbidden', status: 403, code: 'agreements_required' }));
		const screen = await open();
		await expect.element(screen.getByRole('alert')).toMatchTextContent(AGREEMENTS_REQUIRED_MESSAGE);
	});
});

describe('two-factor', () => {
	const prompt = async (screen: Screen) => {
		await expect
			.element(screen.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
		expect(rows(screen).elements()).toHaveLength(0);
		await none(submit(screen));
	};

	it('is asked for in place of everything, and nothing is read', async () => {
		session.mfaEnrolled = false;
		const screen = await open();
		await prompt(screen);
		expect(list).not.toHaveBeenCalled();
	});

	it('is asked for when the list says mfa_required', async () => {
		list.mockRejectedValue(mfaRequired());
		await prompt(await open());
	});

	it('is asked for when a grant or a removal says mfa_required, with focus in the content', async () => {
		grant.mockRejectedValue(mfaRequired());
		const granting = await sent();
		await prompt(granting);
		await vi.waitFor(() => expect(focused()).toContain('Set up two-factor'));
		granting.unmount();

		remove.mockRejectedValue(mfaRequired());
		const removing = await asked();
		await confirm(removing).click();
		await none(dialog(removing));
		await prompt(removing);
		await vi.waitFor(() => expect(focused()).toContain('Set up two-factor'));
	});

	it('reads the list once two-factor is on', async () => {
		session.mfaEnrolled = false;
		const screen = await open();
		await prompt(screen);
		session.mfaEnrolled = true;
		await expect.element(rows(screen).first()).toBeVisible();
	});
});

describe('who may do what', () => {
	it('tells an admin of a verified organizer what a grant does, by the form', async () => {
		const screen = await ready();
		await expect
			.element(
				screen.getByText(
					`With access, a platform can act for ${ORG}. If OPEN approved it to send matches, it can add and confirm matches in the Events of ${ORG}, and correct or void the ones it sent.`
				)
			)
			.toBeVisible();
		await expect
			.element(
				screen.getByText(
					'Access starts at once. Only enter a client ID that you got from the platform itself.'
				)
			)
			.toBeVisible();
		await expect
			.element(field(screen))
			.toHaveAccessibleDescription('The platform gives you its client ID.');
	});

	it('gives a match manager the list alone, and says that an admin does the rest', async () => {
		session.organizers = [{ ...ADMIN, role: 'match_manager' }];
		const screen = await ready();
		expect(rows(screen).elements()).toHaveLength(3);
		expect(screen.getByRole('button').elements()).toHaveLength(0);
		await none(field(screen));
		await expect
			.element(screen.getByText(`An admin of ${ORG} grants a platform access and removes it.`))
			.toBeVisible();
	});

	it('gives an admin of an unverified organizer the removal and no form', async () => {
		session.organizers = [{ ...ADMIN, verified: false }];
		const screen = await ready();
		await none(field(screen));
		await expect
			.element(screen.getByText(`OPEN must verify ${ORG} before you can grant a platform access.`))
			.toBeVisible();
		await removeButton(screen).click();
		await confirm(screen).click();
		await expect.element(screen.getByText(REMOVED)).toBeVisible();
	});

	it('stays as it was when a later read of the memberships fails', async () => {
		const screen = await ready();
		await field(screen).fill('f-planner');
		// What `loadAccountState` leaves after a failed read.
		session.organizersFailed = true;
		session.organizers = [];
		await settle();
		await expect.element(field(screen)).toHaveValue('f-planner');
		await expect.element(screen.getByText(ORG, { exact: true })).toBeVisible();
		expect(list).toHaveBeenCalledOnce();
	});
});

describe('a grant', () => {
	it('sends the trimmed ID once, then shows the row, empties the field and names both', async () => {
		const screen = await sent('  f-planner ');
		await expect.element(screen.getByText(GRANTED)).toBeVisible();
		expect(grant.mock.calls.map(([code, id]) => [code, id])).toEqual([[CODE, 'f-planner']]);
		// Among the granted ones, in the order of their client IDs.
		expect(names(screen)).toEqual([
			'Saltmarsh Sign-ups',
			'Bracketwren',
			'Paddle Planner',
			'Quillcourt Leagues'
		]);
		await expect.element(field(screen)).toHaveValue('');
		await vi.waitFor(() =>
			expect(focused()).toBe(
				`${GRANTED} Check that this is the platform you meant. If it isn't, remove its access below.`
			)
		);
		expect(list).toHaveBeenCalledOnce();
	});

	it.each([
		['an empty field', '   ', 'Enter the client ID.'],
		['a long one', 'x'.repeat(256), 'Keep the client ID to 255 characters or fewer.']
	])('refuses %s without a call', async (_, id, text) => {
		const screen = await sent(id);
		await expect.element(field(screen)).toHaveAccessibleDescription(text);
		await expect.element(field(screen)).toHaveFocus();
		await expect.element(field(screen)).toHaveValue(id);
		expect(grant).not.toHaveBeenCalled();
	});

	it('takes an ID of 255 characters', async () => {
		await sent('x'.repeat(255));
		await vi.waitFor(() => expect(grant).toHaveBeenCalledOnce());
	});

	it('cannot be sent again while it is out, and no removal can start', async () => {
		const answer = deferred<OrganizerPlatform>();
		grant.mockReturnValue(answer.promise);
		const screen = await sent();
		await expect.element(submit(screen)).toHaveAttribute('aria-busy', 'true');
		press(submit(screen));
		(field(screen).element() as HTMLInputElement).form?.requestSubmit();
		press(removeButton(screen));
		await settle();
		expect(grant).toHaveBeenCalledOnce();
		expect(dialog(screen).elements()).toHaveLength(0);
		answer.resolve(PLANNER);
		await expect.element(screen.getByText(GRANTED)).toBeVisible();
		await expect.element(submit(screen)).toHaveAttribute('aria-busy', 'false');
	});

	it('keeps what was typed, with no error, when the two-factor prompt is cancelled', async () => {
		grant.mockRejectedValue(new ReauthCancelled());
		const screen = await sent();
		await expect.element(submit(screen)).toHaveAttribute('aria-busy', 'false');
		await expect.element(field(screen)).toHaveValue('f-planner');
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
		await expect
			.element(field(screen))
			.toHaveAccessibleDescription('The platform gives you its client ID.');
	});

	it('that can not be made says so by the field, without saying why', async () => {
		grant.mockRejectedValue(refusedId());
		const screen = await sent();
		await expect
			.element(field(screen))
			.toHaveAccessibleDescription(
				"This client ID can't be granted. Check it with the platform. OPEN must have approved the platform first."
			);
		await expect.element(field(screen)).toHaveFocus();
		await expect.element(field(screen)).toHaveValue('f-planner');
	});

	it('of a listed platform says so by the field, and reads the list again', async () => {
		grant.mockRejectedValue(alreadyGranted());
		list.mockResolvedValueOnce([WREN]).mockResolvedValueOnce([WREN, PLANNER]);
		const screen = await sent();
		await expect
			.element(field(screen))
			.toHaveAccessibleDescription(`This platform is already listed for ${ORG}.`);
		await expect.element(field(screen)).toHaveFocus();
		await expect.element(field(screen)).toHaveValue('f-planner');
		await vi.waitFor(() => expect(names(screen)).toEqual(['Bracketwren', 'Paddle Planner']));
	});

	it('keeps the form and the old list when the list can not be read again', async () => {
		grant.mockRejectedValue(alreadyGranted());
		list.mockResolvedValueOnce([WREN]).mockRejectedValueOnce(offline());
		const screen = await sent();
		await expect.element(tryAgain(screen)).toBeVisible();
		await expect.element(field(screen)).toHaveValue('f-planner');
		expect(names(screen)).toEqual(['Bracketwren']);
	});

	it.each([
		[
			'a 404',
			notFound(),
			`You can't grant access for ${ORG} right now. You may not be an admin any more, or ${ORG} may not be verified any more. If you became an admin lately, you may have to wait.`
		],
		['a limit', throttled(), 'Too many requests. Try again in a minute.'],
		['a lost connection', offline(), "Can't reach it."],
		['a server error', error({}), 'Something went wrong on our side.']
	])(
		'that meets %s says so with focus, keeps the ID and can be tried again',
		async (_, cause, text) => {
			grant.mockRejectedValueOnce(cause);
			const screen = await sent();
			await expect.element(screen.getByRole('alert')).toMatchTextContent(text);
			await vi.waitFor(() => expect(focused()).toBe(text));
			await expect.element(field(screen)).toHaveValue('f-planner');
			await submit(screen).click();
			await expect.element(screen.getByText(GRANTED)).toBeVisible();
			expect(screen.getByRole('alert').elements()).toHaveLength(0);
		}
	);

	it('keeps the reason when the 404 came from a lost place, and the form goes', async () => {
		grant.mockImplementation(async () => {
			session.organizers = [{ ...ADMIN, verified: false }];
			throw notFound();
		});
		const screen = await sent();
		await none(field(screen));
		await vi.waitFor(() => expect(focused()).toContain("You can't grant access for"));
	});

	it('never loses its row to an older read of the list', async () => {
		const older = deferred<OrganizerPlatform[]>();
		grant.mockRejectedValueOnce(alreadyGranted()).mockResolvedValueOnce(PLANNER);
		list
			.mockResolvedValueOnce([WREN])
			.mockReturnValueOnce(older.promise)
			.mockResolvedValue([WREN, PLANNER]);
		const screen = await sent('d-wren');
		await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
		await field(screen).fill('f-planner');
		await submit(screen).click();
		await expect.element(screen.getByText(GRANTED)).toBeVisible();
		older.resolve([WREN]);
		await settle();
		expect(names(screen)).toEqual(['Bracketwren', 'Paddle Planner']);
	});
});

describe('the confirm', () => {
	it('names the platform and the organizer, and says what a removal does', async () => {
		const screen = await asked();
		await expect.element(dialog(screen)).toHaveAccessibleName('Remove access for Bracketwren?');
		await expect.element(dialog(screen)).toHaveAccessibleDescription(CONFIRM_TEXT);
		await expect.element(cancel(screen)).toHaveFocus();
		expect(remove).not.toHaveBeenCalled();
	});

	it('says that an owned platform stays owned, and the message says so too', async () => {
		list.mockResolvedValue([OWNED, { ...OWNED, relation: 'grant', granted_at: WREN.granted_at }]);
		const screen = await asked('Saltmarsh Sign-ups');
		await expect
			.element(dialog(screen))
			.toHaveAccessibleDescription(
				`This removes the grant only. ${ORG} still owns Saltmarsh Sign-ups, and removing the grant doesn't change what it can do as ${ORG}'s own platform. Matches already recorded stay.`
			);
		await confirm(screen).click();
		await expect
			.element(
				screen.getByText(`The grant for Saltmarsh Sign-ups is removed. ${ORG} still owns it.`)
			)
			.toBeVisible();
		expect(names(screen)).toEqual(['Saltmarsh Sign-ups']);
		await none(removeButton(screen, 'Saltmarsh Sign-ups'));
	});

	it.each([
		['Cancel', (screen: Screen) => cancel(screen).click()],
		['Escape', () => userEvent.keyboard('{Escape}')]
	])('%s changes nothing and gives the button its focus back', async (_, close) => {
		const screen = await asked();
		await close(screen);
		await none(dialog(screen));
		await expect.element(removeButton(screen)).toHaveFocus();
		expect(remove).not.toHaveBeenCalled();
		expect(rows(screen).elements()).toHaveLength(3);
	});
});

describe('a removal', () => {
	it('takes that row alone, and puts focus on the message', async () => {
		const screen = await asked();
		await confirm(screen).click();
		await none(dialog(screen));
		await vi.waitFor(() => expect(focused()).toBe(REMOVED));
		expect(remove.mock.calls.map(([code, id]) => [code, id])).toEqual([[CODE, 'd-wren']]);
		expect(names(screen)).toEqual(['Saltmarsh Sign-ups', 'Quillcourt Leagues']);
		expect(list).toHaveBeenCalledOnce();
	});

	it('is sent once, and the dialog stays until the answer', async () => {
		const answer = deferred<void>();
		remove.mockReturnValue(answer.promise);
		const screen = await asked();
		press(confirm(screen));
		press(confirm(screen));
		await expect.element(confirm(screen)).toHaveAttribute('aria-busy', 'true');
		press(cancel(screen));
		await userEvent.keyboard('{Escape}');
		await settle();
		await expect.element(dialog(screen)).toBeVisible();
		expect(remove).toHaveBeenCalledOnce();
		answer.resolve();
		await none(dialog(screen));
	});

	it('stays open with no error when the two-factor prompt is cancelled', async () => {
		remove.mockRejectedValue(new ReauthCancelled());
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(confirm(screen)).toHaveAttribute('aria-busy', 'false');
		await expect.element(dialog(screen)).toBeVisible();
		expect(dialog(screen).getByRole('alert').elements()).toHaveLength(0);
		expect(rows(screen).elements()).toHaveLength(3);
	});

	it('that meets a 404 counts as done when the list has no such grant', async () => {
		remove.mockRejectedValue(notFound());
		list.mockResolvedValueOnce([OWNED, WREN, QUILL]).mockResolvedValueOnce([OWNED, PLANNER]);
		const screen = await asked();
		await confirm(screen).click();
		await none(dialog(screen));
		await vi.waitFor(() => expect(focused()).toBe(REMOVED));
		expect(names(screen)).toEqual(['Saltmarsh Sign-ups', 'Paddle Planner']);
	});

	it('that meets a 404 while the grant is still there says that it was not allowed', async () => {
		remove.mockRejectedValue(notFound());
		const screen = await asked();
		await confirm(screen).click();
		await expect
			.element(dialog(screen).getByRole('alert'))
			.toMatchTextContent(
				`You can't remove access for Bracketwren right now, so it still has it. You may not be an admin of ${ORG} any more. If you became one lately, you may have to wait.`
			);
		expect(rows(screen).elements()).toHaveLength(3);
		expect(list).toHaveBeenCalledTimes(2);
	});

	it('that meets a 404 and then can not read the list stays, with the reason', async () => {
		remove.mockRejectedValue(notFound());
		list.mockResolvedValueOnce([OWNED, WREN, QUILL]).mockRejectedValueOnce(offline());
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(dialog(screen).getByRole('alert')).toMatchTextContent("Can't reach it.");
		expect(names(screen)).toContain('Bracketwren');
	});

	it('gives focus to the content when its button went with the role', async () => {
		remove.mockImplementation(async () => {
			session.organizers = [{ ...ADMIN, role: 'match_manager' }];
			throw notFound();
		});
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(dialog(screen).getByRole('alert')).toBeVisible();
		await cancel(screen).click();
		await none(dialog(screen));
		await vi.waitFor(() => {
			expect(document.activeElement).not.toBe(document.body);
			expect(screen.container.contains(document.activeElement)).toBe(true);
		});
	});

	it.each([
		['a lost connection', offline(), "Can't reach it."],
		['a server error', error({}), 'Something went wrong on our side.'],
		['a limit', throttled(), 'Too many requests. Try again in a minute.']
	])('that meets %s stays open with the reason, and can be tried again', async (_, cause, text) => {
		remove.mockRejectedValueOnce(cause);
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(dialog(screen).getByRole('alert')).toMatchTextContent(text);
		expect(rows(screen).elements()).toHaveLength(3);
		await confirm(screen).click();
		await expect.element(screen.getByText(REMOVED)).toBeVisible();
	});

	it('does not show an earlier failure when the confirm opens again', async () => {
		remove.mockRejectedValueOnce(offline());
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(dialog(screen).getByRole('alert')).toBeVisible();
		await cancel(screen).click();
		await none(dialog(screen));
		await removeButton(screen, 'Quillcourt Leagues').click();
		await expect
			.element(dialog(screen))
			.toHaveAccessibleName('Remove access for Quillcourt Leagues?');
		expect(dialog(screen).getByRole('alert').elements()).toHaveLength(0);
	});
});

describe('a late answer', () => {
	const dropped = () => new services.AccountChanged();

	it('for another account says nothing', async () => {
		grant.mockRejectedValue(dropped());
		const granting = await sent();
		await expect.element(submit(granting)).toHaveAttribute('aria-busy', 'false');
		expect(granting.getByRole('alert').elements()).toHaveLength(0);
		granting.unmount();
		remove.mockRejectedValue(dropped());
		const removing = await asked();
		await confirm(removing).click();
		await expect.element(confirm(removing)).toHaveAttribute('aria-busy', 'false');
		expect(dialog(removing).getByRole('alert').elements()).toHaveLength(0);
	});

	it('does nothing once the page is gone', async () => {
		const answer = deferred<void>();
		remove.mockReturnValue(answer.promise);
		const screen = await asked();
		press(confirm(screen));
		screen.unmount();
		answer.reject(notFound());
		await settle();
		// A 404 would read the list again.
		expect(list).toHaveBeenCalledOnce();
	});
});
