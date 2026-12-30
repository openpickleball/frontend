/** A club's picture on its admin page, `/clubs/[code]/manage` (frontend#993). Made-up clubs only. */
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the page needs the app styles
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { session } from '#lib/features/auth/index.js';
import { CLUB_TWO_FACTOR_TITLE } from '../copy.js';
import * as services from '../picture-services.js';
import type { ClubProfile } from '../services.js';
import {
	OSIER,
	conflict,
	mfaRequired,
	notFound,
	offline,
	refusal,
	takenDown
} from './clubs-testing.js';
import ManageClubPage from './manage-club-page.svelte';

vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(async () => {}),
	afterNavigate: vi.fn()
}));
// Each change asks who is signed in first.
const { refreshSession } = vi.hoisted(() => ({ refreshSession: vi.fn() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('../picture-services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../picture-services.js')>()),
	uploadClubPicture: vi.fn(),
	removeClubPicture: vi.fn()
}));
const upload = vi.mocked(services.uploadClubPicture);
const remove = vi.mocked(services.removeClubPicture);

// Not API routes, so nothing goes to the dev proxy.
const PICTURE = { small: '/made-up/club-128.png', large: '/made-up/club-512.png' };
const HINT =
	"Use the club's logo or a photo of the place, not of people. Every signed-in player can see it.";
const BLOCKED = 'OPEN Moderators have stopped picture uploads for this club.';
// Chromium encodes canvas.toBlob in idle time, which can take about 5 seconds in a headless page.
const WAIT = { timeout: 10_000 };

type Fields = Partial<Pick<ClubProfile, 'picture' | 'taken_down'>>;
/** What a change does to the clubs the app has, as the real calls do. */
const shows = (fields: Fields) => async () => {
	session.clubs = [{ ...OSIER, ...session.clubs?.[0], ...fields }];
};

const EMAIL = 'warden@example.com';

beforeEach(() => {
	refreshSession.mockReset().mockResolvedValue({ status: 'signed_in', email: EMAIL });
	vi.mocked(toast).mockClear();
	upload.mockReset().mockImplementation(shows({ picture: PICTURE }));
	remove.mockReset().mockImplementation(shows({ picture: null }));
	session.apply({ status: 'signed_in', email: EMAIL });
	session.mfaEnrolled = true;
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

async function open(fields: Fields = {}) {
	session.clubs = [{ ...OSIER, picture: null, taken_down: false, ...fields }];
	const screen = await render(ManageClubPage, { code: OSIER.club });
	return { screen, section: screen.getByRole('region', { name: 'Club picture' }) };
}
type Opened = Awaited<ReturnType<typeof open>>;
const button = ({ section }: Opened, name: string) => section.getByRole('button', { name });
const cropDialog = ({ screen }: Opened) => screen.getByRole('dialog', { name: 'Crop the picture' });

/** Choose a made-up picture as the file picker would, and press Save in the crop. */
async function saveOne(opened: Opened) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 40;
	canvas.getContext('2d')!.fillRect(0, 0, 40, 20);
	const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
	const files = new DataTransfer();
	files.items.add(new File([blob!], 'made-up.png', { type: 'image/png' }));
	const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
	input.files = files.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
	await cropDialog(opened).getByRole('button', { name: 'Save' }).click(WAIT);
}
async function removeIt(opened: Opened) {
	await button(opened, 'Remove picture').click();
	const ask = opened.screen.getByRole('alertdialog', { name: "Remove the club's picture?" });
	await expect.element(ask.getByText("The club's initials will show in its place.")).toBeVisible();
	await ask.getByRole('button', { name: 'Remove' }).click();
	await expect.element(ask).not.toBeInTheDocument();
}

it('comes right after Details, with the initials, what to use and who sees it', async () => {
	const opened = await open();
	const titles = opened.screen.getByRole('heading', { level: 2 }).elements();
	expect(titles.map((title) => title.textContent)).toEqual([
		'Details',
		'Club picture',
		'Organizers',
		'Admins'
	]);
	await expect.element(opened.section.getByText('OL', { exact: true })).toBeVisible();
	await expect.element(opened.section.getByText(HINT)).toBeVisible();
	await expect.element(button(opened, 'Add a picture')).toBeVisible();
	expect(button(opened, 'Remove picture').elements()).toHaveLength(0);
});

it('adds a picture, shows it at once, and removes it after asking', async () => {
	const opened = await open();
	await saveOne(opened);
	await expect.element(cropDialog(opened), WAIT).not.toBeInTheDocument();
	expect(upload).toHaveBeenCalledExactlyOnceWith(OSIER.club, expect.any(Blob));
	expect(toast).toHaveBeenLastCalledWith('Picture saved');
	await vi.waitFor(() =>
		expect(opened.section.element().querySelector('img')?.getAttribute('src')).toBe(PICTURE.large)
	);
	await expect.element(button(opened, 'Change picture')).toBeVisible();
	await removeIt(opened);
	expect(remove).toHaveBeenCalledExactlyOnceWith(OSIER.club);
	expect(toast).toHaveBeenLastCalledWith('Picture removed');
	await expect.element(button(opened, 'Add a picture')).toHaveFocus();
	expect(opened.section.element().querySelector('img')).toBeNull();
});

describe('two-factor', () => {
	it('has no section for an account known to have none, only the notice of the page', async () => {
		session.mfaEnrolled = false;
		const { screen, section } = await open({ picture: PICTURE });
		await expect.element(screen.getByText(CLUB_TWO_FACTOR_TITLE)).toBeVisible();
		expect(section.elements()).toHaveLength(0);
	});

	it('shows the notice when the backend asks for it, and can try again', async () => {
		upload.mockReset().mockRejectedValueOnce(mfaRequired());
		const opened = await open();
		await saveOne(opened);
		await expect.element(cropDialog(opened), WAIT).not.toBeInTheDocument();
		const notice = opened.section.getByText(CLUB_TWO_FACTOR_TITLE);
		await expect.element(notice).toBeVisible();
		await vi.waitFor(() => expect(document.activeElement?.contains(notice.element())).toBe(true));
		expect(document.activeElement).not.toBe(document.body);
		await expect.element(button(opened, 'Add a picture')).toBeVisible();
	});
});

describe('a club OPEN took down', () => {
	it('can lose its picture and gets no other, and focus goes to the title', async () => {
		const opened = await open({ picture: PICTURE, taken_down: true });
		await expect.element(button(opened, 'Remove picture')).toBeVisible();
		expect(button(opened, 'Change picture').elements()).toHaveLength(0);
		expect(document.querySelector('input[type="file"]')).toBeNull();
		await removeIt(opened);
		await expect.element(opened.section).not.toBeInTheDocument();
		await expect
			.element(opened.screen.getByRole('heading', { level: 1, name: OSIER.name }))
			.toHaveFocus();
	});

	it('has no section with no picture', async () => {
		const { screen, section } = await open({ taken_down: true });
		await expect.element(screen.getByTestId('club-taken-down')).toBeVisible();
		expect(section.elements()).toHaveLength(0);
	});
});

const ALERTS = [
	[
		'taken down meanwhile',
		async () => {
			// What the real one does before it throws: the clubs, read again.
			await shows({ taken_down: true })();
			throw takenDown();
		},
		"OPEN took this club's page down, so you can't add or change its picture now."
	],
	['blocked', async () => Promise.reject(conflict('picture_upload_blocked')), BLOCKED],
	[
		'no admin any more',
		async () => Promise.reject(notFound()),
		"You can't change this club's picture right now. You may not be an admin any more."
	],
	[
		'no clear answer',
		async () => Promise.reject(new services.UnclearPictureChange(offline(), true)),
		"We can't tell if that worked. The club shows here as OPEN has it now."
	]
] as const;

describe('a refused upload', () => {
	it.each(ALERTS)('%s: closes the crop, and focus goes to the reason', async (_, refuse, text) => {
		upload.mockReset().mockImplementationOnce(refuse);
		const opened = await open({ picture: PICTURE });
		await saveOne(opened);
		await expect.element(cropDialog(opened), WAIT).not.toBeInTheDocument();
		const alert = opened.section.getByRole('alert');
		await expect.element(alert).toHaveTextContent(text);
		await expect.element(alert).toHaveFocus();
		expect(toast).not.toHaveBeenCalled();
	});

	it('takes Add and Change away once uploads are blocked, and keeps saying so', async () => {
		upload.mockReset().mockRejectedValueOnce(conflict('picture_upload_blocked'));
		const opened = await open({ picture: PICTURE });
		await saveOne(opened);
		await expect.element(opened.section.getByText(BLOCKED)).toBeVisible();
		expect(button(opened, 'Change picture').elements()).toHaveLength(0);
		await removeIt(opened);
		await expect.element(opened.section.getByText(BLOCKED)).toBeVisible();
		expect(button(opened, 'Add a picture').elements()).toHaveLength(0);
	});

	it('stays in the crop when another try can help', async () => {
		upload.mockReset().mockRejectedValueOnce(refusal({ status: 503 }));
		const opened = await open();
		await saveOne(opened);
		await expect
			.element(cropDialog(opened).getByRole('alert'))
			.toHaveTextContent("We couldn't save the picture. Try again later.");
		upload.mockImplementationOnce(shows({ picture: PICTURE }));
		await cropDialog(opened).getByRole('button', { name: 'Save' }).click(WAIT);
		await expect.element(cropDialog(opened), WAIT).not.toBeInTheDocument();
		await expect.element(button(opened, 'Change picture')).toBeVisible();
	});
});

describe('with another account signed in in another tab', () => {
	beforeEach(() => {
		refreshSession.mockResolvedValue({ status: 'signed_in', email: 'someone-else@example.com' });
	});

	it('sends no picture', async () => {
		const opened = await open({ picture: PICTURE });
		await saveOne(opened);
		await expect.element(cropDialog(opened), WAIT).not.toBeInTheDocument();
		expect(refreshSession).toHaveBeenCalledOnce();
		expect(upload).not.toHaveBeenCalled();
		expect(opened.section.getByRole('alert').elements()).toHaveLength(0);
		expect(toast).not.toHaveBeenCalled();
	});

	it('removes none', async () => {
		const opened = await open({ picture: PICTURE });
		await removeIt(opened);
		expect(refreshSession).toHaveBeenCalledOnce();
		expect(remove).not.toHaveBeenCalled();
		expect(toast).not.toHaveBeenCalled();
	});
});

it('says why a removal failed, and keeps the picture', async () => {
	remove.mockReset().mockRejectedValueOnce(notFound());
	const opened = await open({ picture: PICTURE });
	await removeIt(opened);
	await expect.element(opened.section.getByRole('alert')).toMatchTextContent('may not be an admin');
	await expect.element(button(opened, 'Remove picture')).toHaveFocus();
	expect(toast).not.toHaveBeenCalled();
});
