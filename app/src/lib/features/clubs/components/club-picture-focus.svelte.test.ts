/**
 * Where focus goes when the backend refuses a change of a club's picture for want of two-factor, and
 * the app then learns that the account has none, so the picture's section goes (frontend#993).
 * Made-up clubs only.
 */
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the page needs the app styles
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import { CLUB_TWO_FACTOR_TITLE } from '../copy.js';
import * as services from '../picture-services.js';
import { OSIER, mfaRequired } from './clubs-testing.js';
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

const EMAIL = 'warden@example.com';
const PICTURE = { small: '/made-up/club-128.png', large: '/made-up/club-512.png' };
// Chromium encodes canvas.toBlob in idle time, which can take about 5 seconds in a headless page.
const WAIT = { timeout: 10_000 };

beforeEach(() => {
	refreshSession.mockReset().mockResolvedValue({ status: 'signed_in', email: EMAIL });
	upload.mockReset().mockRejectedValue(mfaRequired());
	remove.mockReset().mockRejectedValue(mfaRequired());
	session.apply({ status: 'signed_in', email: EMAIL });
	session.clubs = [{ ...OSIER, picture: PICTURE, taken_down: false }];
	// Not known yet, so the page offers the changes.
	session.mfaEnrolled = null;
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

/** The layout's read after a 403 `mfa_required` lands: the account has no two-factor. */
const learnNone = () => (session.mfaEnrolled = false);

async function open() {
	const screen = await render(ManageClubPage, { code: OSIER.club });
	return { screen, section: screen.getByRole('region', { name: 'Club picture' }) };
}
type Opened = Awaited<ReturnType<typeof open>>;
const crop = ({ screen }: Opened) => screen.getByRole('dialog', { name: 'Crop the picture' });
const confirm = ({ screen }: Opened) => screen.getByRole('alertdialog');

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
	await crop(opened).getByRole('button', { name: 'Save' }).click(WAIT);
}
async function pressRemove(opened: Opened) {
	await opened.section.getByRole('button', { name: 'Remove picture' }).click();
	await confirm(opened).getByRole('button', { name: 'Remove' }).click();
}
const focused = () => document.activeElement!;

/** The section is gone, and focus is on the page's own notice. */
async function expectOnNotice({ screen, section }: Opened) {
	await expect.element(section).not.toBeInTheDocument();
	const notice = screen.getByText(CLUB_TWO_FACTOR_TITLE);
	await expect.element(notice).toBeVisible();
	await vi.waitFor(() => expect(focused()).not.toBe(document.body));
	expect(focused().contains(notice.element())).toBe(true);
	expect(focused().contains(document.querySelector('h1'))).toBe(false);
}

describe('focus goes to the notice of the page', () => {
	it('after an upload, once the crop has closed', async () => {
		const opened = await open();
		await saveOne(opened);
		await expect.element(crop(opened), WAIT).not.toBeInTheDocument();
		await vi.waitFor(() => expect(opened.section.element().contains(focused())).toBe(true));
		learnNone();
		await expectOnNotice(opened);
	});

	it('after an upload, while focus is still in the crop', async () => {
		let inCrop = false;
		upload.mockReset().mockImplementationOnce(async () => {
			// Right after the refusal, before the crop has gone.
			queueMicrotask(() => {
				inCrop = focused().closest('[role="dialog"]') !== null;
				learnNone();
			});
			throw mfaRequired();
		});
		const opened = await open();
		await saveOne(opened);
		await expect.element(crop(opened), WAIT).not.toBeInTheDocument();
		expect(inCrop).toBe(true);
		await expectOnNotice(opened);
	});

	it('after a removal, once its dialog has closed', async () => {
		const opened = await open();
		await pressRemove(opened);
		await expect.element(confirm(opened)).not.toBeInTheDocument();
		await vi.waitFor(() => expect(opened.section.element().contains(focused())).toBe(true));
		learnNone();
		await expectOnNotice(opened);
	});

	it('after a removal, while focus is still in its dialog', async () => {
		let inDialog = false;
		remove.mockReset().mockImplementationOnce(async () => {
			queueMicrotask(() => {
				inDialog = focused().closest('[role="alertdialog"]') !== null;
				learnNone();
			});
			throw mfaRequired();
		});
		const opened = await open();
		await pressRemove(opened);
		await expect.element(confirm(opened)).not.toBeInTheDocument();
		expect(inDialog).toBe(true);
		await expectOnNotice(opened);
	});
});

describe('focus stays where it is', () => {
	it('on a control elsewhere on the page', async () => {
		const opened = await open();
		await saveOne(opened);
		await expect.element(crop(opened), WAIT).not.toBeInTheDocument();
		const copy = opened.screen.getByRole('button', { name: /copy/i });
		(copy.element() as HTMLElement).focus();
		learnNone();
		await expect.element(opened.screen.getByText(CLUB_TWO_FACTOR_TITLE)).toBeVisible();
		await expect.element(copy).toHaveFocus();
	});

	it('in the Edit dialog', async () => {
		const opened = await open();
		await opened.screen.getByRole('button', { name: 'Edit' }).click();
		const name = opened.screen.getByRole('dialog').getByRole('textbox', { name: 'Club name' });
		await name.click();
		learnNone();
		await expect.element(opened.section).not.toBeInTheDocument();
		await expect.element(name).toHaveFocus();
	});
});
