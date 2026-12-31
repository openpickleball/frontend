/** The picture on a club's page, and the report of it (frontend#993). Made-up clubs only. */
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the page needs the app styles
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { session } from '#lib/features/auth/index.js';
import { MADE_UP_PICTURE, MISSING_PICTURE } from '#lib/mocks/test-pictures.js';
import openJson from '../../../api/schema/open.json?raw';
import type { ClubViewDeps } from '../club-view.svelte.js';
import { PICTURE_REPORT_REASONS } from '../picture-copy.js';
import * as pictures from '../picture-services.js';
import * as services from '../services.js';
import ClubPage from './club-page.svelte';
import { conflict, noMatches, noRankings, offline } from './clubs-testing.js';

vi.mock('#lib/features/auth/index.js', async (importOriginal) => {
	const real = await importOriginal<typeof import('#lib/features/auth/index.js')>();
	return {
		...real,
		watchSameAccount: () => ({ ...real.watchSameAccount(), stillSameAccount: async () => true })
	};
});
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	reportClub: vi.fn(),
	joinClub: vi.fn()
}));
vi.mock('../picture-services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../picture-services.js')>()),
	reportClubPicture: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn(), snapshot: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
const report = vi.mocked(pictures.reportClubPicture);

const PICTURE = { small: MADE_UP_PICTURE, large: '/made-up/club-512.png' };
const CLUB: services.ClubPageData = {
	club: 'C-TEST-0001',
	name: 'Osier Lane Club',
	city: 'Fenwater',
	region: 'North Fen',
	picture: PICTURE,
	taken_down: false,
	member_count: 12,
	is_member: false
};

let account = 0;
beforeEach(() => {
	vi.clearAllMocks();
	report.mockReset().mockResolvedValue({ club: CLUB.club, reason: 'other', created_at: 'x' });
	// A new account for each test: a report's answer is kept for the visit.
	session.apply({ status: 'signed_in', email: `player${++account}@example.com` });
	session.clubs = [];
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

async function open(
	club: Partial<services.ClubPageData> = {},
	ownCode: ClubViewDeps['ownCode'] = async () => 'P-MADE-UP',
	read: () => Promise<Partial<services.ClubPageData>> = async () => ({})
) {
	const deps: Partial<ClubViewDeps> = {
		fetchClub: async () => ({ ...CLUB, ...club, ...(await read()) }),
		settledClubs: async () => {},
		ownCode,
		fetchSettings: async () => null,
		myClubs: async () => []
	};
	const members = async () => ({ items: [], count: 0 });
	const screen = await render(ClubPage, {
		code: CLUB.club,
		deps,
		members,
		rankings: noRankings,
		matches: noMatches
	});
	await expect.element(screen.getByRole('heading', { level: 1, name: CLUB.name })).toBeVisible();
	return screen;
}
type Screen = Awaited<ReturnType<typeof open>>;
const image = (screen: Screen) =>
	screen.container.querySelector<HTMLImageElement>('img[data-slot="avatar-image"]');
const initials = (screen: Screen) => screen.getByText('OL', { exact: true });
const reportPicture = (screen: Screen) => screen.getByRole('button', { name: 'Report picture' });
const reportClub = (screen: Screen) => screen.getByRole('button', { name: 'Report this club' });

it('shows the small picture in the header, and nothing more to a screen reader', async () => {
	const screen = await open();
	await vi.waitFor(() => expect(image(screen)?.checkVisibility()).toBe(true));
	expect(image(screen)?.getAttribute('src')).toBe(MADE_UP_PICTURE);
	expect(image(screen)?.closest('[aria-hidden="true"]')).not.toBeNull();
	expect(initials(screen).element().checkVisibility()).toBe(false);
});

it.each([
	['no picture', null],
	['a picture whose address fails', { small: MISSING_PICTURE, large: MISSING_PICTURE }]
])('shows the initials with %s', async (_, picture) => {
	const screen = await open({ picture });
	await expect.element(initials(screen)).toBeVisible();
});

it('offers the report of the picture under the one of the club, only with a picture', async () => {
	const screen = await open();
	const section = screen.getByRole('region', { name: 'Something wrong with this club?' });
	const names = section.getByRole('button').elements();
	expect(names.map((b) => b.textContent?.trim())).toEqual(['Report this club', 'Report picture']);
	await screen.unmount();
	const none = await open({ picture: null });
	await expect.element(reportClub(none)).toBeVisible();
	expect(reportPicture(none).elements()).toHaveLength(0);
});

it.each([
	['an admin of the club', () => (session.clubs = [{ ...CLUB }]), 'P-MADE-UP'],
	['an account whose clubs are unknown', () => (session.clubs = null), 'P-MADE-UP'],
	['an account with no player', () => {}, null]
])('is not there for %s', async (_, arrange, own) => {
	arrange();
	const screen = await open({}, async () => own);
	expect(reportPicture(screen).elements()).toHaveLength(0);
});

it('sends one of the five reasons, and can be pressed again for the 409', async () => {
	const screen = await open();
	await reportPicture(screen).click();
	const dialog = screen.getByRole('dialog', { name: 'Report this picture' });
	await expect
		.element(
			dialog.getByText(
				"Your report goes to OPEN Moderators. The club's admins never learn that the picture was reported."
			)
		)
		.toBeVisible();
	const radios = dialog.getByRole('radio').elements();
	expect(radios.map((radio) => radio.textContent?.trim())).toEqual([
		'Sexual content',
		'Violence or hate',
		"It isn't this club",
		"It shows a person who shouldn't be in it",
		'Something else'
	]);
	await dialog.getByRole('radio', { name: "It shows a person who shouldn't be in it" }).click();
	await dialog.getByRole('button', { name: 'Send report' }).click();
	await expect.element(dialog).not.toBeInTheDocument();
	expect(report.mock.calls).toEqual([[CLUB.club, 'shows_a_person']]);
	expect(toast).toHaveBeenCalledWith('Thanks. OPEN Moderators will review this picture.');

	report.mockRejectedValueOnce(conflict('picture_report_exists'));
	await reportPicture(screen).click();
	await dialog.getByRole('radio', { name: 'Something else' }).click();
	await dialog.getByRole('button', { name: 'Send report' }).click();
	await expect
		.element(dialog.getByRole('alert'))
		.toHaveTextContent(
			"You already have an open report on this club's picture. OPEN Moderators will review it."
		);
});

it('stays after the club itself was reported', async () => {
	vi.mocked(services.reportClub).mockResolvedValueOnce({
		club: CLUB.club,
		reason: 'other',
		created_at: 'x'
	});
	const screen = await open();
	await reportClub(screen).click();
	await screen.getByRole('radio', { name: 'Something else' }).click();
	await screen.getByRole('button', { name: 'Send report' }).click();
	await expect
		.element(screen.getByText('You reported this club. OPEN Moderators will review it.'))
		.toBeVisible();
	await expect.element(reportPicture(screen)).toBeVisible();
});

describe('after a join', () => {
	const NEWER = { small: `${MADE_UP_PICTURE}#newer`, large: '/made-up/newer-512.png' };
	const src = (screen: Screen) => image(screen)?.getAttribute('src');

	/** `then` is what the read of the club after the join does. */
	async function join(then: () => Promise<Partial<services.ClubPageData>>) {
		let reads = 0;
		vi.mocked(services.joinClub).mockResolvedValueOnce({ ...CLUB, home_club: false });
		const screen = await open({}, undefined, async () => (reads++ === 0 ? {} : then()));
		await vi.waitFor(() => expect(src(screen)).toBe(MADE_UP_PICTURE));
		await screen.getByRole('button', { name: `Join ${CLUB.name}` }).click();
		await screen.getByRole('alertdialog').getByRole('button', { name: 'Join' }).click();
		await expect.element(screen.getByRole('button', { name: `Leave ${CLUB.name}` })).toBeVisible();
		return screen;
	}

	it('shows the picture that the club has then', async () => {
		const screen = await join(async () => ({ is_member: true, picture: NEWER }));
		expect(src(screen)).toBe(NEWER.small);
		await expect.element(reportPicture(screen)).toBeVisible();
	});

	it('takes the picture and its report away when the club has none any more', async () => {
		const screen = await join(async () => ({ is_member: true, picture: null }));
		await expect.element(initials(screen)).toBeVisible();
		expect(reportPicture(screen).elements()).toHaveLength(0);
		await expect.element(reportClub(screen)).toBeVisible();
	});

	it('keeps the picture when the club can not be read again', async () => {
		const screen = await join(async () => {
			throw offline();
		});
		expect(src(screen)).toBe(MADE_UP_PICTURE);
		await expect.element(reportPicture(screen)).toBeVisible();
	});
});

it('has a label for every reason the backend takes', () => {
	const { components } = JSON.parse(openJson) as {
		components: { schemas: Record<string, { enum: string[] }> };
	};
	expect(PICTURE_REPORT_REASONS.map(({ value }) => value).sort()).toEqual(
		components.schemas.ClubPictureReportReason.enum.toSorted()
	);
});
