/** "Someone else" in Simple view offers to invite a friend nobody was found for (frontend#899). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import type { SearchResult } from '#lib/features/find-players/index.js';
import {
	button,
	code,
	finds,
	fullDraft,
	group,
	h1,
	nameOf,
	openRecord
} from './simple-record-testing.js';

// The router and the page state are stand-ins: `simple-record-history` keeps a made-up history.
vi.mock('$app/navigation', async () => ({
	goto: (await import('./simple-record-history.svelte.js')).fakeGoto
}));
vi.mock('$app/state', async () => ({
	page: (await import('./simple-record-history.svelte.js')).fakePage
}));
vi.mock('./step-back.js', async () => ({
	stepBack: (await import('./simple-record-history.svelte.js')).back
}));

afterEach(() => session.reset());

const EMPTY = 'No players found. Check the spelling or enter their OPEN Code.';
const HELP =
	"Not on OPEN yet? They need an account before you can add them. The players and scores you've entered stay here until you close the app or sign out, so you can come back and finish.";
const field = () => page.getByRole('textbox', { name: 'Name or OPEN Code' });
const invite = () => button('Invite them to OPEN');

async function look(text: string, options: Parameters<typeof openRecord>[0] = {}) {
	const opened = await openRecord(options);
	await group('Your partner').getByRole('button', { name: 'Someone else' }).click();
	await userEvent.fill(field(), text);
	return opened;
}

describe('the invite in Someone else', () => {
	it('shows when nobody has the name, and the status says so too', async () => {
		await look('zzqx');
		await expect.element(invite()).toBeVisible();
		await expect.element(page.getByRole('status')).toHaveTextContent(`${EMPTY} ${HELP}`);
	});

	it('leaves the match as it was', async () => {
		const draft = fullDraft({ partner: { code: null, name: '' } });
		await look('zzqx', { draft });
		await expect.element(invite()).toBeVisible();
		await button('Go back without choosing').click();
		await expect.element(h1('Record a match')).toBeVisible();
		await expect.element(page.getByText(nameOf('kit'), { exact: true }).first()).toBeVisible();
	});

	it.each([
		['too many searches', { ok: false, kind: 'throttled', retryAfter: 20 }, /^Too many searches/],
		['no connection', { ok: false, kind: 'offline', retryAfter: null }, /^We can't reach/],
		['any other failure', { ok: false, kind: 'other', retryAfter: null }, /^We couldn't search/]
	] as [string, SearchResult, RegExp][])('does not show after %s', async (_, answer, message) => {
		await look('zzqx', { search: async () => answer });
		await expect.element(page.getByText(message)).toBeVisible();
		expect(invite().elements()).toHaveLength(0);
	});

	it('does not show for a code no player has', async () => {
		await look(code('kit'));
		await expect.element(page.getByText(/^We couldn't find a player with this code/)).toBeVisible();
		expect(invite().elements()).toHaveLength(0);
	});

	it('does not show when everybody found is in the match already', async () => {
		const tamsin = { code: code('tamsin'), name: nameOf('tamsin') };
		await look('tams', { search: finds(tamsin) });
		await expect.element(page.getByRole('status')).toHaveTextContent('0 players found.');
		expect(invite().elements()).toHaveLength(0);
	});
});
