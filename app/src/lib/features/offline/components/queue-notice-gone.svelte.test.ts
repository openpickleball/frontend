/**
 * A saved match whose earlier matches no longer stand (frontend#783, Brad's decision A): it is never
 * sent by itself, No checks first, and the player records or deletes it. Made-up players and account.
 */
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type Match, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
import { createOfflineQueue } from '../queue.svelte.js';
import type { SendOutcome } from '../send.js';
import { memoryStore } from '../store.js';
import QueueNotice from './queue-notice.svelte';

const OWN = 'P-AAAA-BBBB' as PlayerCode;
const [FIRST, SECOND] = ['MAT1111AAAA', 'MAT1111BBBB'].map(
	(random) => buildCode('match', random) as MatchCode
);
const earlier = (code: MatchCode) =>
	({
		code,
		status: 'pending',
		teamA: { side: 'a', players: [{ code: OWN, displayName: 'Tamsin Vale' }] },
		teamB: { side: 'b', players: [{ code: 'P-CCCC-DDDD', displayName: 'Kit Ashdown' }] },
		games: [{ number: 1, teamA: 11, teamB: 6 }]
	}) as unknown as Match;
const body = {
	format: 'singles' as const,
	played_on: '2026-11-14',
	team_a: [OWN],
	team_b: ['P-CCCC-DDDD'],
	games: [{ team_a: 11, team_b: 6 }]
};

/** The notice over a match that asks about `asked`. `reads` answers each read in turn. */
async function asking(asked: MatchCode[], reads: (Match[] | Error | Promise<Match[]>)[]) {
	const store = memoryStore();
	const send = vi
		.fn<() => Promise<SendOutcome>>()
		.mockResolvedValueOnce({ kind: 'ask', earlier: asked.map(earlier) })
		.mockResolvedValue({ kind: 'retry', offline: false });
	const queue = createOfflineQueue({
		store,
		send,
		online: () => true,
		newId: () => 'one',
		exclusive: (work) => work()
	});
	await queue.setAccount('avery.nightjar@example.test');
	await queue.add({ own: OWN, body, form: {} });
	await vi.waitFor(() => expect(queue.asking).toHaveLength(1));
	const readEarlier = vi.fn(async () => {
		const next = await (reads.shift() ?? []);
		if (next instanceof Error) throw next;
		return next;
	});
	const onopen = vi.fn();
	const screen = await render(QueueNotice, { queue, onfix: vi.fn(), onopen, readEarlier });
	return { store, queue, send, onopen, screen };
}

const heading = (screen: Awaited<ReturnType<typeof asking>>['screen']) =>
	screen.getByRole('heading', { name: 'Matches not sent yet' });

it('says the earlier match was voided, and records nothing by itself', async () => {
	const { store, send, screen } = await asking([FIRST], [[]]);
	const gone = screen.getByTestId('queue-gone');
	await expect.element(gone.getByText("This match wasn't sent")).toBeVisible();
	await expect
		.element(
			gone.getByText(
				'OPEN had a match between these teams on this day, but it was voided. Record this match if you played it, or delete it.'
			)
		)
		.toBeVisible();
	for (const name of ['Record this match', 'Delete']) {
		await expect
			.element(gone.getByRole('button', { name }))
			.toHaveAccessibleDescription(/but it was voided/);
	}
	expect(store.all()[0].problem).toMatchObject({ earlier: [FIRST], gone: true });
	expect(send).toHaveBeenCalledOnce();
});

it('speaks of the earlier matches when there were more than one', async () => {
	const { screen } = await asking([FIRST, SECOND], [[]]);
	await expect
		.element(screen.getByText(/OPEN had matches between these teams on this day, but they/))
		.toBeVisible();
});

it('Delete deletes it from the device, and focus moves to the main area', async () => {
	const main = document.createElement('main');
	main.id = 'main';
	document.body.append(main);
	const { store, send, screen } = await asking([FIRST], [[]]);
	await screen.getByRole('button', { name: 'Delete' }).click();
	await vi.waitFor(() => expect(store.all()).toEqual([]));
	await vi.waitFor(() => expect(document.activeElement).toBe(main));
	expect(send).toHaveBeenCalledOnce();
	main.remove();
});

it('No reads again first, and keeps a match whose earlier match was voided since', async () => {
	const { store, onopen, screen } = await asking([FIRST], [[earlier(FIRST)], []]);
	await expect.element(screen.getByRole('link', { name: '11-6' })).toBeVisible();
	await screen.getByRole('button', { name: "No, it's the same match" }).click();
	await expect.element(screen.getByTestId('queue-gone')).toBeVisible();
	expect(store.all()).toHaveLength(1);
	expect(onopen).not.toHaveBeenCalled();
	await expect.element(heading(screen)).toHaveFocus();
});

it('No asks again about the ones left when only some were voided', async () => {
	const both = [earlier(FIRST), earlier(SECOND)];
	const left = [earlier(SECOND)];
	const { store, onopen, screen } = await asking([FIRST, SECOND], [both, left, left]);
	await expect.element(screen.getByRole('link', { name: '11-6' }).nth(1)).toBeVisible();
	await screen.getByRole('button', { name: "No, it's the same match" }).click();
	await vi.waitFor(() => expect(store.all()[0].problem?.earlier).toEqual([SECOND]));
	await expect.element(screen.getByTestId('same-teams')).toBeVisible();
	await expect
		.element(screen.getByRole('link', { name: '11-6' }))
		.toHaveAttribute('href', `/matches/${SECOND}`);
	expect(screen.getByTestId('queue-gone').query()).toBeNull();
	expect(onopen).not.toHaveBeenCalled();
});

it('says so when the device cannot store what No found, and keeps the question', async () => {
	const { store, onopen, screen } = await asking([FIRST], [[earlier(FIRST)], []]);
	await expect.element(screen.getByRole('link', { name: '11-6' })).toBeVisible();
	vi.spyOn(store, 'update').mockRejectedValueOnce(new Error('Quota exceeded.'));
	await screen.getByRole('button', { name: "No, it's the same match" }).click();
	const note = screen.getByText(
		"Couldn't save your answer on this device. Reload the page, then try again."
	);
	await expect.element(note).toHaveFocus();
	expect(store.all()[0].problem).toMatchObject({ earlier: [FIRST] });
	expect(store.all()[0].problem?.gone).toBeUndefined();
	expect(screen.getByTestId('queue-gone').query()).toBeNull();
	expect(onopen).not.toHaveBeenCalled();
});

it('No deletes and opens the match when the check gets no answer', async () => {
	const { store, onopen, screen } = await asking(
		[FIRST],
		[[earlier(FIRST)], new Error('No answer.')]
	);
	await expect.element(screen.getByRole('link', { name: '11-6' })).toBeVisible();
	await screen.getByRole('button', { name: "No, it's the same match" }).click();
	await vi.waitFor(() => expect(store.all()).toEqual([]));
	expect(onopen).toHaveBeenCalledWith(FIRST);
});

it('moves focus to the heading when the question turns into the voided notice', async () => {
	const read = Promise.withResolvers<Match[]>();
	const { screen } = await asking([FIRST], [read.promise]);
	const yes = screen.getByRole('button', { name: 'Yes, we played again' });
	(yes.element() as HTMLElement).focus();
	await expect.element(yes).toHaveFocus();
	read.resolve([]);
	await expect.element(screen.getByTestId('queue-gone')).toBeVisible();
	await expect.element(heading(screen)).toHaveFocus();
});
