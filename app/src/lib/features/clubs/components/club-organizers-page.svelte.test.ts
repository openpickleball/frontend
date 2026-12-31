/** `/clubs/[code]/organizers` (frontend#518). Made-up clubs and codes only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { AGREEMENTS_REQUIRED, AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
import { ReauthCancelled, agreements, session } from '#lib/features/auth/index.js';
import { AccountChanged } from '#lib/features/organizer/index.js';
import {
	CLUB_TWO_FACTOR_TITLE,
	ENTER_ORGANIZER_CODE,
	organizersLoadFailed,
	ORGANIZER_CODE_HINT,
	ORGANIZER_LISTED,
	ORGANIZER_UNKNOWN,
	allowNotAllowed,
	organizersEmpty,
	organizersIntro,
	stopNotAllowed
} from '../copy.js';
import * as services from '../services.js';
import type { ClubOrganizer } from '../services.js';
import ClubOrganizersPage from './club-organizers-page.svelte';
import {
	OSIER,
	conflict,
	deferred,
	mfaRequired,
	notFound,
	offline,
	refusal,
	takenDown,
	throttled
} from './clubs-testing.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listClubOrganizers: vi.fn(),
	allowOrganizer: vi.fn(),
	stopOrganizer: vi.fn()
}));
const list = vi.mocked(services.listClubOrganizers);
const allow = vi.mocked(services.allowOrganizer);
const stop = vi.mocked(services.stopOrganizer);

const grant = (organizer: string, created_at = '2026-09-01T12:00:00Z'): ClubOrganizer => ({
	organizer,
	created_at
});
const FIRST = grant('G-AAAA-0001');
const THIRD = grant('G-CCCC-0003', '2026-11-20T12:00:00Z');
const NAME = OSIER.name;

beforeEach(() => {
	vi.clearAllMocks();
	list.mockReset().mockResolvedValue([FIRST, THIRD]);
	allow.mockReset();
	stop.mockReset().mockResolvedValue();
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
	session.clubs = [OSIER];
	session.mfaEnrolled = true;
});
afterEach(() => {
	agreements.reset();
	session.reset();
});

const open = () => render(ClubOrganizersPage, { code: OSIER.club });
type Screen = Awaited<ReturnType<typeof open>>;
const rows = (screen: Screen) => screen.getByTestId('club-organizer');
const texts = (screen: Screen) =>
	rows(screen)
		.elements()
		.map((row) => (row as HTMLElement).innerText.replace(/\s+/g, ' ').trim());
const field = (screen: Screen) => screen.getByRole('textbox', { name: "Organizer's OPEN Code" });
const submit = (screen: Screen) => screen.getByRole('button', { name: 'Allow organizer' });
const dialog = (screen: Screen) => screen.getByRole('alertdialog');
const focusSays = (text: string) =>
	vi.waitFor(() =>
		expect(document.activeElement?.textContent?.replace(/\s+/g, ' ').trim()).toBe(text)
	);
async function ready() {
	const screen = await open();
	await expect.element(field(screen)).toBeVisible();
	return screen;
}
async function allowing(code: string) {
	const screen = await ready();
	await field(screen).fill(code);
	await submit(screen).click();
	return screen;
}
async function stopping(code = FIRST.organizer) {
	const screen = await ready();
	await screen.getByRole('button', { name: `Stop ${code}` }).click();
	await expect.element(dialog(screen)).toBeVisible();
	return screen;
}
const confirm = (screen: Screen) =>
	dialog(screen).getByRole('button', { name: 'Stop', exact: true }).click();

describe('the list', () => {
	it('has each organizer by its OPEN Code with the date, and says what it means', async () => {
		const screen = await ready();
		expect(texts(screen)).toEqual([
			'G-AAAA-0001 Allowed since 1 September 2026 Stop G-AAAA-0001',
			'G-CCCC-0003 Allowed since 20 November 2026 Stop G-CCCC-0003'
		]);
		for (const line of organizersIntro(NAME)) {
			await expect.element(screen.getByText(line)).toBeVisible();
		}
		const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
		await expect
			.element(trail.getByRole('link', { name: 'Club' }))
			.toHaveAttribute('href', '/clubs/C-TEST-0001/manage');
	});

	it('says when it is empty, with the form still there', async () => {
		list.mockResolvedValue([]);
		const screen = await ready();
		await expect.element(screen.getByText(organizersEmpty(NAME))).toBeVisible();
	});

	it('asks for two-factor and reads nothing when the account has none', async () => {
		session.mfaEnrolled = false;
		const screen = await open();
		await expect.element(screen.getByText(CLUB_TWO_FACTOR_TITLE)).toBeVisible();
		expect(list).not.toHaveBeenCalled();
		expect(field(screen).elements()).toHaveLength(0);
	});

	it('ends on the two-factor link when the list is refused before two-factor is known', async () => {
		session.mfaEnrolled = null;
		list.mockRejectedValue(mfaRequired());
		const screen = await open();
		await expect.element(screen.getByRole('link', { name: 'Set up two-factor' })).toBeVisible();
		expect(list).toHaveBeenCalledOnce();
		expect(rows(screen).elements()).toHaveLength(0);
	});

	it('asks for two-factor when the backend does', async () => {
		list.mockRejectedValue(mfaRequired());
		const screen = await open();
		await expect.element(screen.getByText(CLUB_TWO_FACTOR_TITLE)).toBeVisible();
	});

	it.each([
		['offline', offline(), organizersLoadFailed('network')],
		[
			'the updated terms',
			refusal({ status: 403, kind: 'forbidden', code: AGREEMENTS_REQUIRED }),
			AGREEMENTS_REQUIRED_MESSAGE
		]
	])('says what stopped the read, and tries again: %s', async (_, error, text) => {
		if (error.code === AGREEMENTS_REQUIRED) agreements.status = 'held';
		list.mockRejectedValueOnce(error);
		const screen = await open();
		await expect.element(screen.getByText(text)).toBeVisible();
		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect.element(rows(screen).first()).toBeVisible();
	});
});

describe('allowing one', () => {
	it('sends the code as typed but for spaces around it, by keyboard, and lists it in place', async () => {
		allow.mockResolvedValue(grant('G-BBBB-0002', '2026-12-19T12:00:00Z'));
		const screen = await ready();
		await expect.element(field(screen)).toHaveAccessibleDescription(ORGANIZER_CODE_HINT);
		await field(screen).click();
		await userEvent.keyboard(' g-bbbb-0002 {Enter}');
		await focusSays(`G-BBBB-0002 can now use ${NAME}'s name.`);
		expect(allow).toHaveBeenCalledExactlyOnceWith(OSIER.club, 'g-bbbb-0002');
		expect(texts(screen).map((text) => text.slice(0, 11))).toEqual([
			'G-AAAA-0001',
			'G-BBBB-0002',
			'G-CCCC-0003'
		]);
		await expect.element(field(screen)).toHaveValue('');
	});

	it('asks for a code, and sends nothing', async () => {
		const screen = await allowing('  ');
		await expect.element(field(screen)).toHaveAccessibleDescription(ENTER_ORGANIZER_CODE);
		await expect.element(field(screen)).toHaveFocus();
		expect(allow).not.toHaveBeenCalled();
	});

	it.each([
		['an unknown code', notFound(), ORGANIZER_UNKNOWN],
		['a 422', refusal({ status: 422, kind: 'validation' }), ORGANIZER_UNKNOWN],
		['one on the list', conflict('already_granted'), ORGANIZER_LISTED]
	])('says so at the field: %s', async (_, error, text) => {
		allow.mockRejectedValue(error);
		const screen = await allowing('G-NONE-0000');
		await expect.element(field(screen)).toHaveAccessibleDescription(text);
		await expect.element(field(screen)).toHaveFocus();
		await expect.element(field(screen)).toHaveValue('G-NONE-0000');
	});

	it('does not blame the code when the clubs could not be read again', async () => {
		allow.mockImplementation(async () => {
			session.clubsFailed = true;
			throw notFound();
		});
		const screen = await allowing('G-BBBB-0002');
		await focusSays(allowNotAllowed(NAME));
		expect(screen.getByText(ORGANIZER_UNKNOWN).elements()).toHaveLength(0);
	});

	it.each([
		['a club taken down', takenDown(), takenDown().message],
		['too many', throttled(), 'Too many requests. Try again in a minute.'],
		['a lost answer', offline(), "Can't reach OPEN."]
	])('says what stopped it: %s', async (_, error, text) => {
		allow.mockRejectedValue(error);
		await allowing('G-BBBB-0002');
		await focusSays(text);
	});

	it.each([
		['Cancel of the code prompt', new ReauthCancelled()],
		['another account', new AccountChanged()]
	])('says nothing after %s', async (_, error) => {
		allow.mockRejectedValue(error);
		const screen = await allowing('G-BBBB-0002');
		await expect.element(submit(screen)).toHaveAttribute('aria-disabled', 'false');
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
		await expect.element(field(screen)).toHaveValue('G-BBBB-0002');
	});

	it('gives way to the two-factor prompt', async () => {
		allow.mockRejectedValue(mfaRequired());
		const screen = await allowing('G-BBBB-0002');
		await expect.element(screen.getByText(CLUB_TWO_FACTOR_TITLE)).toBeVisible();
		expect(field(screen).elements()).toHaveLength(0);
	});

	it('sends one at a time', async () => {
		const { promise, resolve } = deferred<ClubOrganizer>();
		allow.mockReturnValue(promise);
		const screen = await allowing('G-BBBB-0002');
		(submit(screen).element() as HTMLElement).click();
		resolve(grant('G-BBBB-0002'));
		await expect.element(rows(screen).nth(2)).toBeVisible();
		expect(allow).toHaveBeenCalledOnce();
	});
});

describe('stopping one', () => {
	it('says what stops and what stays, then takes the row away', async () => {
		const screen = await stopping();
		await expect.element(dialog(screen)).toHaveAccessibleName('Stop G-AAAA-0001?');
		await expect
			.element(dialog(screen))
			.toHaveAccessibleDescription(
				`They can't add Events or matches under ${NAME}'s name any more, not even in an Event that names it already. Events and matches already recorded stay as they are.`
			);
		await confirm(screen);
		await focusSays(`G-AAAA-0001 can't use ${NAME}'s name any more.`);
		expect(stop).toHaveBeenCalledExactlyOnceWith(OSIER.club, 'G-AAAA-0001');
		expect(texts(screen)).toHaveLength(1);
	});

	it('counts a 404 as stopped when the list does not have it any more', async () => {
		stop.mockRejectedValue(notFound());
		const screen = await stopping();
		list.mockResolvedValue([THIRD]);
		await confirm(screen);
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(texts(screen)).toHaveLength(1);
	});

	it('says that it still can when the list has it after a 404', async () => {
		stop.mockRejectedValue(notFound());
		const screen = await stopping();
		await confirm(screen);
		await expect
			.element(dialog(screen).getByText(stopNotAllowed('G-AAAA-0001', NAME)))
			.toBeVisible();
	});

	it('stays open and says what stopped it', async () => {
		stop.mockRejectedValue(offline());
		const screen = await stopping();
		await confirm(screen);
		await expect.element(dialog(screen).getByText("Can't reach OPEN.")).toBeVisible();
	});

	it('gives focus back on Cancel', async () => {
		const screen = await stopping();
		await dialog(screen).getByRole('button', { name: 'Cancel' }).click();
		await expect.element(screen.getByRole('button', { name: 'Stop G-AAAA-0001' })).toHaveFocus();
		expect(stop).not.toHaveBeenCalled();
	});

	it('gives way to the two-factor prompt', async () => {
		stop.mockRejectedValue(mfaRequired());
		const screen = await stopping();
		await confirm(screen);
		await expect.element(screen.getByText(CLUB_TWO_FACTOR_TITLE)).toBeVisible();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
	});
});
