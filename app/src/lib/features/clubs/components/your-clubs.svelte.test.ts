/** "Your clubs", the last section of Home (frontend#993). Made-up clubs only. */
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AGREEMENTS_REQUIRED, AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
import { MyClubs } from '../my-clubs.svelte.js';
import type { MyClub } from '../services.js';
import {
	ALDER_MINE,
	OSIER_MINE,
	TARNWICK,
	deferred,
	offline,
	refusal,
	throttled
} from './clubs-testing.js';
import YourClubs from './your-clubs.svelte';

const OWN = 'P-TEST-0001';
const TARNWICK_MINE: MyClub = { ...TARNWICK, picture: null, home_club: false };
const UNREACHED = "We can't load your clubs right now. Check your connection and try again.";
const OUR_SIDE =
	"We can't load your clubs right now. Something went wrong on our side. Wait a moment, then try again.";

const section = page.getByRole('region', { name: 'Your clubs', exact: true });
const tryAgain = page.getByRole('button', { name: 'Try again', exact: true });
const text = (element: Element) => (element as HTMLElement).innerText.replace(/\s+/g, ' ').trim();

/** The section with its clubs loaded. Each answer is a list, or a failure to throw. */
async function open(...answers: (MyClub[] | Promise<MyClub[]> | Error)[]) {
	const read = vi.fn(async () => {
		const answer = answers.shift();
		if (answer instanceof Error) throw answer;
		return answer ?? [];
	});
	const clubs = new MyClubs(read);
	await clubs.load(OWN);
	const onnone = vi.fn();
	const screen = await render(YourClubs, { clubs, onnone });
	return { clubs, read, onnone, screen };
}

it('lists the clubs in the order sent, each a link to its page', async () => {
	await open([OSIER_MINE, TARNWICK_MINE, ALDER_MINE]);
	const links = section.getByRole('listitem').getByRole('link');
	await expect.element(links.first()).toBeVisible();
	expect(links.elements().map((link) => [link.getAttribute('href'), text(link)])).toEqual([
		['/clubs/C-TEST-0001', 'Osier Lane Club ,Home club Fenwater, North Fen'],
		['/clubs/C-TEST-0002', 'Tarnwick Paddle Club Tarnwick'],
		['/clubs/C-TEST-0003', 'Alder Court']
	]);
});

it('marks no club as the home club when there is none', async () => {
	await open([ALDER_MINE]);
	await expect.element(section.getByRole('link', { name: 'Alder Court' })).toBeVisible();
	expect(page.getByText('Home club').elements()).toHaveLength(0);
});

it('shows nothing with no club', async () => {
	const { screen } = await open([]);
	expect(screen.container.textContent?.trim()).toBe('');
	expect(section.elements()).toHaveLength(0);
});

it('shows nothing before the clubs are in', async () => {
	const clubs = new MyClubs(() => new Promise(() => {}));
	const screen = await render(YourClubs, { clubs, onnone: () => {} });
	expect(screen.container.textContent?.trim()).toBe('');
	void clubs.load(OWN);
	await expect.poll(() => clubs.status).toBe('loading');
	expect(screen.container.textContent?.trim()).toBe('');
});

it.each([
	['with no connection', offline(), UNREACHED],
	['on our side', refusal(), OUR_SIDE],
	[
		'after too many requests',
		throttled(),
		"We can't load your clubs right now. Too many requests in a short time. Wait a minute, then try again."
	],
	[
		'for the updated terms',
		refusal({ kind: 'forbidden', status: 403, code: AGREEMENTS_REQUIRED }),
		AGREEMENTS_REQUIRED_MESSAGE
	]
])('says that the read failed %s', async (_name, error, message) => {
	await open(error);
	await expect.element(section.getByRole('alert')).toHaveTextContent(message);
	await expect.element(tryAgain).toBeVisible();
	expect(section.getByRole('listitem').elements()).toHaveLength(0);
});

it('keeps the message and a busy button while it tries again, then focuses the clubs', async () => {
	const answer = deferred<MyClub[]>();
	const { onnone, read } = await open(offline(), answer.promise);
	await tryAgain.click();
	await expect.element(tryAgain).toHaveAttribute('aria-busy', 'true');
	await expect.element(section.getByRole('alert')).toHaveTextContent(UNREACHED);
	(tryAgain.element() as HTMLElement).click();
	expect(read).toHaveBeenCalledTimes(2);
	answer.resolve([OSIER_MINE]);
	await expect.element(section.getByRole('link', { name: /^Osier Lane Club/ })).toBeVisible();
	await expect.element(section).toHaveFocus();
	expect(onnone).not.toHaveBeenCalled();
});

it('leaves focus to the page when there are no clubs after all', async () => {
	const { onnone } = await open(offline(), []);
	await tryAgain.click();
	await expect.poll(() => onnone.mock.calls.length).toBe(1);
	expect(section.elements()).toHaveLength(0);
});

it('keeps focus on the button when it failed again, with the new reason', async () => {
	const { onnone } = await open(offline(), refusal());
	await tryAgain.click();
	await expect.element(section.getByRole('alert')).toHaveTextContent(OUR_SIDE);
	await expect.element(tryAgain).toHaveAttribute('aria-busy', 'false');
	await expect.element(tryAgain).toHaveFocus();
	expect(onnone).not.toHaveBeenCalled();
});

it.each([
	['clubs', [OSIER_MINE]],
	['no clubs', []]
])('moves no focus when the page went away before %s came', async (_name, later) => {
	const answer = deferred<MyClub[]>();
	const { clubs, onnone, screen } = await open(offline(), answer.promise);
	await tryAgain.click();
	await screen.unmount();
	answer.resolve(later);
	await expect.poll(() => clubs.status).toBe('ready');
	await new Promise((done) => setTimeout(done));
	expect(onnone).not.toHaveBeenCalled();
	expect(document.activeElement).toBe(document.body);
});

it.each([
	['clubs', [OSIER_MINE]],
	['no clubs', []]
])('leaves focus where the player moved it before %s came', async (_name, later) => {
	const elsewhere = document.createElement('button');
	document.body.append(elsewhere);
	const answer = deferred<MyClub[]>();
	const { clubs, onnone } = await open(offline(), answer.promise);
	await tryAgain.click();
	elsewhere.focus();
	answer.resolve(later);
	await expect.poll(() => clubs.status).toBe('ready');
	await new Promise((done) => setTimeout(done));
	expect(document.activeElement).toBe(elsewhere);
	expect(onnone).not.toHaveBeenCalled();
	elsewhere.remove();
});
