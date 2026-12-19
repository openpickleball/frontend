/** The Clubs section of Organize (frontend#518). Made-up clubs only. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
import { loadAccountState, session } from '#lib/features/auth/index.js';
import { CLUBS_EMPTY_TEXT, CLUBS_EMPTY_TITLE, CLUBS_ERROR, CLUBS_LOADING } from '../copy.js';
import { BARE, OSIER, TARNWICK } from './clubs-testing.js';
import ClubsSection from './clubs-section.svelte';

vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	loadAccountState: vi.fn(async () => {})
}));

beforeEach(() => {
	vi.mocked(loadAccountState).mockReset();
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
});
afterEach(() => session.reset());

async function open() {
	const screen = await render(ClubsSection);
	return { screen, section: screen.getByRole('region', { name: 'Clubs' }) };
}
const createLink = (section: Awaited<ReturnType<typeof open>>['section']) =>
	section.getByRole('link', { name: 'Create a club' });

it('lists the clubs by name with their place, each a link to its page', async () => {
	session.clubs = [TARNWICK, OSIER, BARE];
	const { section } = await open();
	const links = section.getByRole('listitem').getByRole('link');
	await expect.element(links.first()).toBeVisible();
	expect(
		links
			.elements()
			.map((link) => [
				link.getAttribute('href'),
				(link as HTMLElement).innerText.replace(/\s+/g, ' ').trim()
			])
	).toEqual([
		['/clubs/C-TEST-0003', 'Alder Court'],
		['/clubs/C-TEST-0001', 'Osier Lane Club Fenwater, North Fen'],
		['/clubs/C-TEST-0002', 'Tarnwick Paddle Club Tarnwick']
	]);
	await expect.element(createLink(section)).toHaveAttribute('href', '/clubs/new');
});

it('says that there are none, with the way to create one', async () => {
	session.clubs = [];
	const { section } = await open();
	await expect.element(section.getByText(CLUBS_EMPTY_TITLE)).toBeVisible();
	await expect.element(section.getByText(CLUBS_EMPTY_TEXT)).toBeVisible();
	await expect.element(createLink(section)).toBeVisible();
});

it('waits for clubs that are not read yet', async () => {
	const { section } = await open();
	await expect.element(section.getByText(CLUBS_LOADING)).toBeVisible();
	expect(section.getByText(CLUBS_EMPTY_TITLE).elements()).toHaveLength(0);
});

it('says that they could not be read, never that there are none, and tries again', async () => {
	session.clubs = [];
	session.clubsFailed = true;
	vi.mocked(loadAccountState).mockImplementation(async () => {
		session.clubs = [OSIER];
		session.clubsFailed = false;
	});
	const { section } = await open();
	await expect.element(section.getByText(CLUBS_ERROR)).toBeVisible();
	expect(section.getByText(CLUBS_EMPTY_TITLE).elements()).toHaveLength(0);
	await section.getByRole('button', { name: 'Try again' }).click();
	await expect.element(section.getByRole('link', { name: /Osier Lane Club/ })).toBeVisible();
	expect(document.activeElement).not.toBe(document.body);
});

it('names the updated terms when they hold the clubs back', async () => {
	session.clubsHeld = true;
	const { section } = await open();
	await expect.element(section.getByText(AGREEMENTS_REQUIRED_MESSAGE)).toBeVisible();
	expect(section.getByText(CLUBS_LOADING).elements()).toHaveLength(0);
});
