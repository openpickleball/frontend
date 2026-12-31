/** A club's page for a signed-in player, `/clubs/{code}` (frontend#993). Made-up clubs only. */
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the page needs the app styles
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tick } from 'svelte';
import { cleanup, render } from 'vitest-browser-svelte';
import { AGREEMENTS_REQUIRED, AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
import { agreements, session } from '#lib/features/auth/index.js';
import openJson from '../../../api/schema/open.json?raw';
import type { ClubViewDeps } from '../club-view.svelte.js';
import { REPORT_REASONS } from '../copy.js';
import * as services from '../services.js';
import ClubPage from './club-page.svelte';
import {
	conflict,
	deferred,
	noMatches,
	noRankings,
	notFound,
	offline,
	refusal,
	throttled
} from './clubs-testing.js';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	reportClub: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn(), snapshot: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
const report = vi.mocked(services.reportClub);

const CLUB: services.ClubPageData = {
	club: 'C-TEST-0001',
	name: 'Osier Lane Club',
	city: 'Fenwater',
	region: 'North Fen',
	picture: null,
	taken_down: false,
	member_count: 12,
	is_member: false
};
const ADMIN_CLUB = { club: CLUB.club, name: CLUB.name, city: CLUB.city, region: CLUB.region };
const MEMBERS: services.ClubMembersPage = {
	items: [{ code: 'P-TEST-0001', display_name: 'Bea Sorrel' }],
	count: 1
};
const LINK = 'https://app.openpb.org/clubs/C-TEST-0001';
const UNVERIFIED = "OPEN hasn't verified this club.";

const share = vi.fn(async (data: ShareData) => void data);
const writeText = vi.fn(async (text: string) => void text);
const set = (name: string, value: unknown) =>
	Object.defineProperty(navigator, name, { configurable: true, value });

let account = 0;
beforeEach(() => {
	vi.clearAllMocks();
	share.mockReset().mockResolvedValue(undefined);
	writeText.mockReset().mockResolvedValue(undefined);
	set('share', share);
	set('canShare', undefined);
	set('clipboard', { writeText });
	// A new account for each test: a report's answer is kept for the visit.
	session.apply({ status: 'signed_in', email: `player${++account}@example.com` });
	session.clubs = [];
});
afterEach(async () => {
	await cleanup();
	session.reset();
	agreements.reset();
	for (const name of ['share', 'canShare', 'clipboard']) Reflect.deleteProperty(navigator, name);
});

async function open(deps: Partial<ClubViewDeps> = {}, club: Partial<services.ClubPageData> = {}) {
	const all: Partial<ClubViewDeps> = {
		fetchClub: async () => ({ ...CLUB, ...club }),
		settledClubs: async () => {},
		ownCode: async () => 'P-MADE-UP',
		fetchSettings: async () => null,
		myClubs: async () => [],
		...deps
	};
	return render(ClubPage, {
		code: CLUB.club,
		deps: all,
		members: async () => MEMBERS,
		rankings: noRankings,
		matches: noMatches
	});
}
type Screen = Awaited<ReturnType<typeof open>>;
const button = (screen: Screen, name: string) => screen.getByRole('button', { name, exact: true });
const h1 = (screen: Screen, name: string) => screen.getByRole('heading', { level: 1, name });
const manage = (screen: Screen) => screen.getByRole('link', { name: 'Manage club' });
const reportButton = (screen: Screen) => button(screen, 'Report this club');

describe('the header', () => {
	it('has the initials, the name, the place and that OPEN has not verified the club', async () => {
		const screen = await open();
		await expect.element(h1(screen, CLUB.name)).toBeVisible();
		await expect.element(screen.getByText('OL', { exact: true })).toBeVisible();
		await expect.element(screen.getByText('Fenwater, North Fen')).toBeVisible();
		await expect.element(screen.getByText(UNVERIFIED)).toBeVisible();
		expect(document.title).toBe('Osier Lane Club · OPEN Pickleball');
		const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
		expect(trail.element().textContent?.replace(/\s+/g, ' ').trim()).toBe('HomeOsier Lane Club');
		await expect.element(trail.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
	});

	it('says how many members it has', async () => {
		const screen = await open();
		await expect.element(screen.getByText('12 members', { exact: true })).toBeVisible();
		await screen.unmount();
		const one = await open({}, { member_count: 1 });
		await expect.element(one.getByText('1 member', { exact: true })).toBeVisible();
		await one.unmount();
		const none = await open({}, { member_count: 0 });
		await expect.element(h1(none, CLUB.name)).toBeVisible();
		expect(none.container.innerText).not.toMatch(/\b0\b/);
	});

	it('leaves out a place it does not have, and every part that comes later', async () => {
		const screen = await open({}, { city: '', region: '' });
		await expect.element(h1(screen, CLUB.name)).toBeVisible();
		expect(screen.container.querySelector('[data-testid="player-place"]')).toBeNull();
		const text = screen.container.innerText;
		expect(text).not.toMatch(/picture|soon/i);
		const titles = screen.getByRole('heading', { level: 2 }).elements();
		expect(titles.map((title) => title.textContent)).toEqual([
			'Rankings',
			'Members',
			'Matches',
			'Something wrong with this club?'
		]);
	});
});

describe('while there is no club to show', () => {
	it('loads with one status, and shows nothing half done', async () => {
		const club = deferred<services.ClubPageData | null>();
		const screen = await open({ fetchClub: () => club.promise });
		await expect.element(h1(screen, 'Club')).toBeVisible();
		await expect.element(screen.getByRole('status').first()).toHaveTextContent('Loading the club…');
		expect(document.title).toBe('Club · OPEN Pickleball');
		club.resolve(CLUB);
		await expect.element(h1(screen, CLUB.name)).toBeVisible();
	});

	it('is the not found page for a 404, with no word about why', async () => {
		const screen = await open({ fetchClub: async () => null });
		await expect.element(h1(screen, "We couldn't find this page")).toBeVisible();
		expect(screen.container.innerText).not.toMatch(/club|moderator|taken|report/i);
	});

	it.each([
		['the connection', offline(), "We can't load this club right now. Check your connection"],
		['anything else', refusal(), "We can't load this club right now."],
		[
			'the updated terms',
			refusal({
				kind: 'forbidden',
				status: 403,
				code: AGREEMENTS_REQUIRED,
				message: AGREEMENTS_REQUIRED_MESSAGE
			}),
			AGREEMENTS_REQUIRED_MESSAGE
		]
	])('says that it failed for %s, and Try again shows the club', async (_, error, text) => {
		if (error.code === AGREEMENTS_REQUIRED) agreements.status = 'held';
		const fetchClub = vi.fn<ClubViewDeps['fetchClub']>().mockRejectedValueOnce(error);
		fetchClub.mockResolvedValue(CLUB);
		const screen = await open({ fetchClub });
		await expect.element(screen.getByRole('alert')).toMatchTextContent(text);
		await button(screen, 'Try again').click();
		await expect.element(h1(screen, CLUB.name)).toHaveFocus();
	});
});

describe('Share', () => {
	const status = (screen: Screen) => screen.getByTestId('share-status');

	it('sends a fixed text and the link, never the name', async () => {
		const screen = await open();
		await button(screen, 'Share').click();
		expect(share.mock.calls).toEqual([[{ text: 'A pickleball club on OPEN', url: LINK }]]);
		await expect.element(status(screen)).toBeEmptyDOMElement();
		expect(writeText).not.toHaveBeenCalled();
	});

	it('copies the link alone where the device has no share menu', async () => {
		set('share', undefined);
		const screen = await open();
		await button(screen, 'Share').click();
		await expect.element(status(screen)).toHaveTextContent('Link copied.');
		expect(writeText.mock.calls).toEqual([[LINK]]);
		await expect.element(button(screen, 'Share')).toHaveFocus();
	});

	it('offers the copy when the share menu failed, then the link to copy by hand', async () => {
		share.mockRejectedValue(new DOMException('Not allowed', 'NotAllowedError'));
		writeText.mockRejectedValueOnce(new Error('denied'));
		const screen = await open();
		await button(screen, 'Share').click();
		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent("We couldn't open the share menu. Copy the link instead.");
		await button(screen, 'Copy link').click();
		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent("Couldn't copy. Select the link and copy it by hand.");
		await expect.element(screen.getByText(LINK)).toBeVisible();
		await button(screen, 'Copy link').click();
		await expect.element(status(screen)).toHaveTextContent('Link copied.');
		expect(screen.getByText(LINK).elements()).toHaveLength(0);
	});
});

describe('Manage club', () => {
	it('is there for an admin of the club, who has no report', async () => {
		session.clubs = [ADMIN_CLUB];
		const screen = await open();
		await expect.element(manage(screen)).toHaveAttribute('href', '/clubs/C-TEST-0001/manage');
		expect(reportButton(screen).elements()).toHaveLength(0);
	});

	it('is not there for an admin of another club, and the report is', async () => {
		session.clubs = [{ ...ADMIN_CLUB, club: 'C-TEST-0002' }];
		const screen = await open();
		await expect.element(reportButton(screen)).toBeVisible();
		expect(manage(screen).elements()).toHaveLength(0);
	});

	it.each([
		['were never read', null],
		['are from before a failed read, with this club', [ADMIN_CLUB]],
		['are from before a failed read, without it', [{ ...ADMIN_CLUB, club: 'C-TEST-0002' }]]
	])('is not there when the clubs %s, and neither is the report', async (_, clubs) => {
		[session.clubs, session.clubsFailed] = [clubs, true];
		const screen = await open();
		await expect.element(button(screen, 'Share')).toBeVisible();
		expect(manage(screen).elements()).toHaveLength(0);
		expect(reportButton(screen).elements()).toHaveLength(0);
	});
});

describe('Report this club', () => {
	const section = (screen: Screen) =>
		screen.getByRole('region', { name: 'Something wrong with this club?' });
	async function send(screen: Screen, reason = "It isn't a real club") {
		await reportButton(screen).click();
		await screen.getByRole('radio', { name: reason }).click();
		await button(screen, 'Send report').click();
	}

	it('has a reason for each one the backend takes', () => {
		const schema = JSON.parse(openJson).components.schemas.ClubReportReason as { enum: string[] };
		expect(REPORT_REASONS.map(({ value }) => value).sort()).toEqual([...schema.enum].sort());
		expect(new Set(REPORT_REASONS.map(({ label }) => label)).size).toBe(schema.enum.length);
	});

	it('says what a report does, before it is sent', async () => {
		const screen = await open();
		await expect
			.element(section(screen))
			.toMatchTextContent(
				"You can report it to OPEN Moderators, for example if its name is offensive or it isn't a real club."
			);
		await reportButton(screen).click();
		const dialog = screen.getByRole('dialog', { name: 'Report this club' });
		await expect.element(dialog.getByText('Club: Osier Lane Club')).toBeVisible();
		await expect
			.element(
				dialog.getByText(
					"The club's admins never learn that it was reported. A report doesn't change anything by itself. OPEN Moderators review it and decide what to do."
				)
			)
			.toBeVisible();
		expect(dialog.getByRole('radio').elements()).toHaveLength(5);
	});

	it.each([
		['201', null, 'You reported this club. OPEN Moderators will review it.'],
		[
			'409',
			conflict('report_open'),
			'You already have an open report on this club. OPEN Moderators will review it.'
		],
		['404', notFound(), "This club can't be reported now."]
	])('ends in a sentence after a %s, for the rest of the visit', async (_, error, text) => {
		if (error) report.mockRejectedValueOnce(error);
		else report.mockResolvedValueOnce({ club: CLUB.club, reason: 'other', created_at: 'x' });
		const screen = await open();
		await send(screen);
		await expect.element(section(screen).getByText(text, { exact: true })).toHaveFocus();
		expect(report.mock.calls).toEqual([[CLUB.club, 'not_a_real_club']]);
		expect(reportButton(screen).elements()).toHaveLength(0);
		await screen.unmount();
		const again = await open();
		await expect.element(again.getByText(text, { exact: true })).toBeVisible();
		expect(reportButton(again).elements()).toHaveLength(0);
	});

	it.each([
		['the limit of a day', throttled(), "You've sent too many reports today. Try again"],
		['no connection', offline(), 'This needs a connection. Check it, then try again.'],
		['a fault', refusal(), "We couldn't send the report. Try again."]
	])('keeps the dialog open after %s', async (_, error, text) => {
		report.mockRejectedValueOnce(error);
		const screen = await open();
		await send(screen);
		const dialog = screen.getByRole('dialog', { name: 'Report this club' });
		await expect.element(dialog.getByRole('alert')).toMatchTextContent(text);
		await expect.element(button(screen, 'Send report')).toBeVisible();
	});

	it('keeps its open dialog when a later read of the clubs fails', async () => {
		const screen = await open();
		await reportButton(screen).click();
		await screen.getByRole('radio', { name: 'Something else' }).click();
		[session.clubs, session.clubsFailed] = [null, true];
		await tick();
		await expect.element(screen.getByRole('dialog', { name: 'Report this club' })).toBeVisible();
		await expect.element(screen.getByRole('radio', { name: 'Something else' })).toBeChecked();
	});

	it('is left out for an account known to have no player, and only then', async () => {
		const none = await open({ ownCode: async () => null });
		await expect.element(h1(none, CLUB.name)).toBeVisible();
		expect(reportButton(none).elements()).toHaveLength(0);
		await none.unmount();
		const unknown = await open({ ownCode: async () => Promise.reject(offline()) });
		await expect.element(reportButton(unknown)).toBeVisible();
	});
});

it('tells an admin that the page is taken down, with no Share, no report and no reason', async () => {
	session.clubs = [{ ...ADMIN_CLUB, taken_down: true }];
	const screen = await open({}, { taken_down: true });
	const notice = screen.getByTestId('club-taken-down');
	await expect
		.element(notice)
		.toHaveTextContent("OPEN took this club's page down. Only its admins can see it.");
	await expect.element(manage(screen)).toBeVisible();
	expect(button(screen, 'Share').elements()).toHaveLength(0);
	expect(screen.container.innerText).not.toMatch(/report/i);
});
