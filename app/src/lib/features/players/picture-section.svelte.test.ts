/**
 * The picture section that a player's details and a club's admin page share. What it does for a player
 * is in `profile-picture-section*.test.ts`: here is what the caller chooses. No photos.
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import PictureSection from './picture-section.svelte';
import type { PictureOutcome } from './types.js';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
beforeEach(() => vi.mocked(toast).mockClear());

const PICTURE = { small: '/made-up/club-128.png', large: '/made-up/club-512.png' };
const HINT = 'Use a drawing of a duck.';
// Chromium encodes canvas.toBlob in idle time, which can take about 5 seconds in a headless page.
const WAIT = { timeout: 10_000 };

const PROPS = {
	title: 'Duck picture',
	name: 'Osier Lane',
	picture: null as typeof PICTURE | null,
	mayUpload: true,
	busy: false,
	error: null as string | null,
	onupload: async (): Promise<PictureOutcome> => 'saved',
	onremove: async () => true,
	onclear: () => {},
	confirm: { title: 'Remove the duck?', text: 'Letters will show.' },
	addId: 'duck-add',
	hint: HINT,
	cropTitle: 'Crop the duck'
};
const open = (props: Partial<typeof PROPS> = {}) => render(PictureSection, { ...PROPS, ...props });
type Screen = Awaited<ReturnType<typeof open>>;

/** Choose a made-up picture as the file picker would, and wait for the crop. */
async function crop(screen: Screen) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 40;
	canvas.getContext('2d')!.fillRect(0, 0, 40, 20);
	const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
	const files = new DataTransfer();
	files.items.add(new File([blob!], 'made-up.png', { type: 'image/png' }));
	const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
	input.files = files.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
	const dialog = screen.getByRole('dialog', { name: 'Crop the duck' });
	await expect.element(dialog, WAIT).toBeVisible();
	return dialog;
}

it('has the title, the initials, the hint and the id it is given', async () => {
	const screen = await open();
	const section = screen.getByRole('region', { name: 'Duck picture' });
	await expect.element(section.getByText('OL', { exact: true })).toBeVisible();
	await expect.element(section.getByText(HINT)).toBeVisible();
	await expect
		.element(section.getByRole('button', { name: 'Add a picture' }))
		.toHaveAttribute('id', 'duck-add');
});

it('has the hint only beside an upload', async () => {
	const screen = await open({ picture: PICTURE, mayUpload: false });
	await expect.element(screen.getByRole('button', { name: 'Remove picture' })).toBeVisible();
	expect(screen.getByText(HINT).elements()).toHaveLength(0);
});

it('asks before a removal in the words it is given', async () => {
	const screen = await open({ picture: PICTURE });
	await screen.getByRole('button', { name: 'Remove picture' }).click();
	const ask = screen.getByRole('alertdialog', { name: 'Remove the duck?' });
	await expect.element(ask.getByText('Letters will show.')).toBeVisible();
});

it('stays in the crop after "retry", and says why there', async () => {
	const screen = await open({ onupload: async () => 'retry' });
	const dialog = await crop(screen);
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect.element(dialog.getByRole('button', { name: 'Save' }), WAIT).toBeVisible();
	await screen.rerender({ error: 'Too big a duck.' });
	await expect.element(dialog.getByText('Too big a duck.')).toBeVisible();
	expect(toast).not.toHaveBeenCalled();
});

it('closes the crop after "over", with no toast, and moves focus to the message', async () => {
	const screen = await open({ onupload: async () => 'over', error: 'No ducks here.' });
	const dialog = await crop(screen);
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect.element(dialog, WAIT).not.toBeInTheDocument();
	const alert = screen.getByRole('alert');
	await expect.element(alert).toHaveTextContent('No ducks here.');
	await expect.element(alert).toHaveFocus();
	expect(toast).not.toHaveBeenCalled();
});
