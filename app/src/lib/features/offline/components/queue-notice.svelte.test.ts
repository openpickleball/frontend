import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { accountKey } from '../account.js';
import { createOfflineQueue } from '../queue.svelte.js';
import type { SendOutcome } from '../send.js';
import { memoryStore } from '../store.js';
import type { MatchBody } from '../types.js';
import QueueNotice from './queue-notice.svelte';

// Made-up players and account.
const EMAIL = 'avery.nightjar@example.test';
const OWN = 'P-AAAA-BBBB';
const body = (day: string): MatchBody => ({
	format: 'doubles',
	played_on: day,
	team_a: [OWN, 'P-CCCC-DDDD'],
	team_b: ['P-EEEE-FFFF', 'P-GGGG-HHHH'],
	games: [
		{ team_a: 11, team_b: 6 },
		{ team_a: 11, team_b: 8 }
	]
});

let ids = 0;
async function setup(waiting: number, outcome?: SendOutcome) {
	let online = false;
	const send = vi.fn(async (): Promise<SendOutcome> => outcome ?? { kind: 'retry', offline: true });
	const queue = createOfflineQueue({
		store: memoryStore(),
		send,
		online: () => online,
		newId: () => `n${++ids}`,
		exclusive: (work) => work()
	});
	await queue.setAccount(EMAIL);
	for (let i = 0; i < waiting; i++) {
		await queue.add({ own: OWN, body: body(`2026-11-1${i + 1}`), form: {} });
	}
	const onfix = vi.fn();
	const screen = await render(QueueNotice, { queue, onfix });
	return { queue, screen, send, onfix, goOnline: () => (online = true) };
}

describe('QueueNotice', () => {
	it('shows nothing when every match is sent', async () => {
		const { screen } = await setup(0);
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('says how many matches wait and that they go when back online', async () => {
		const { screen } = await setup(2);
		await expect.element(screen.getByText('2 matches waiting to send')).toBeVisible();
		await expect
			.element(
				screen.getByText("They're saved on this device. We'll send them when you're back online.")
			)
			.toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Send now' })).not.toBeInTheDocument();
		await expect.element(screen.getByRole('status')).toBeVisible();
	});

	it('tells the player once that old matches were deleted', async () => {
		const store = memoryStore();
		const queue = createOfflineQueue({
			store,
			send: vi.fn(async (): Promise<SendOutcome> => ({ kind: 'retry', offline: true })),
			online: () => false,
			exclusive: (work) => work()
		});
		await store.put({
			id: 'old',
			account: await accountKey(EMAIL),
			own: OWN,
			body: body('2026-01-01'),
			form: {},
			queuedAt: '2026-01-01T10:00:00Z',
			problem: null
		});
		await queue.setAccount(EMAIL);
		const screen = await render(QueueNotice, { queue, onfix: vi.fn() });
		await expect
			.element(
				screen.getByText(
					"A match you recorded offline was deleted from this device because it still hadn't been sent after 30 days."
				)
			)
			.toBeVisible();
		await screen.getByRole('button', { name: 'OK' }).click();
		await expect.element(screen.getByTestId('queue-expired')).not.toBeInTheDocument();
		expect(await store.expiredCount(await accountKey(EMAIL))).toBe(0);
	});

	it('offers Send now after a server failure, and sends', async () => {
		const { queue, screen, send, goOnline } = await setup(1);
		goOnline();
		queue.online = true;
		send.mockResolvedValueOnce({ kind: 'retry', offline: false });
		await queue.flush();
		await expect.element(screen.getByText('1 match waiting to send')).toBeVisible();
		await expect
			.element(screen.getByText("We couldn't send it yet. We'll try again when you open the app."))
			.toBeVisible();

		send.mockResolvedValueOnce({ kind: 'sent', match: { code: 'M-9QF6-RD2K-X3BP' } as Match });
		await screen.getByRole('button', { name: 'Send now' }).click();
		await expect.element(screen.getByText('1 match waiting to send')).not.toBeInTheDocument();
	});

	it('asks the player to accept the updated terms, then offers Send now', async () => {
		const { queue, screen, send, goOnline } = await setup(1, { kind: 'agreements' });
		goOnline();
		queue.online = true;
		await queue.flush();
		await expect
			.element(
				screen.getByText('To send it, accept the updated terms at the top of the page first.')
			)
			.toBeVisible();
		expect(screen.getByTestId('queue-refused').query()).toBeNull();

		send.mockResolvedValueOnce({ kind: 'sent', match: { code: 'M-9QF6-RD2K-X3BP' } as Match });
		await screen.getByRole('button', { name: 'Send now' }).click();
		await expect.element(screen.getByText('1 match waiting to send')).not.toBeInTheDocument();
	});

	it('asks the player to sign in again after a 401', async () => {
		const { queue, screen, goOnline } = await setup(1, { kind: 'signin' });
		goOnline();
		queue.online = true;
		await queue.flush();
		await expect
			.element(screen.getByText('Your session ended. Sign in again to send it.'))
			.toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Send now' })).not.toBeInTheDocument();
	});

	it('shows a refused match with its messages, Fix and Delete', async () => {
		const { queue, screen, onfix, goOnline } = await setup(1, {
			kind: 'refused',
			problem: {
				kind: 'invalid',
				message: "Some details weren't accepted.",
				fields: { 'team_b.0': ['No player has this OPEN code.'] }
			}
		});
		goOnline();
		await queue.flush();

		const refused = screen.getByTestId('queue-refused');
		await expect.element(refused.getByText("This match wasn't recorded")).toBeVisible();
		await expect.element(refused.getByText('Played 11 Nov 2026 · 11-6, 11-8')).toBeVisible();
		await expect.element(refused.getByText('No player has this OPEN code.')).toBeVisible();
		await expect.element(refused).toHaveAttribute('role', 'alert');
		await expect.element(screen.getByText(/waiting to send/)).not.toBeInTheDocument();

		await screen.getByRole('button', { name: 'Fix and record again' }).click();
		expect(onfix).toHaveBeenCalledWith(expect.objectContaining({ id: queue.refused[0].id }));

		await screen.getByRole('button', { name: 'Delete' }).click();
		await expect.element(refused).not.toBeInTheDocument();
		expect(queue.unsent).toBe(0);
	});

	it('offers no Fix for a match the backend refused for another reason', async () => {
		const { queue, screen, goOnline } = await setup(1, {
			kind: 'refused',
			problem: {
				kind: 'refused',
				message: "We couldn't record this match. You can only record a match you played in.",
				fields: {}
			}
		});
		goOnline();
		await queue.flush();
		await expect
			.element(screen.getByText(/You can only record a match you played in/))
			.toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: 'Fix and record again' }))
			.not.toBeInTheDocument();
		await expect.element(screen.getByRole('button', { name: 'Delete' })).toBeVisible();
	});
});

describe('QueueNotice: the same teams again', () => {
	const [FIRST, SECOND] = ['MAT1111AAAA', 'MAT1111BBBB'].map(
		(random) => buildCode('match', random) as MatchCode
	);
	const player = (code: string, displayName: string) => ({ code, displayName });
	/** An earlier match, with the player on team B. */
	const earlier = (code: MatchCode) =>
		({
			code,
			status: 'pending',
			teamA: { side: 'a', players: [player('P-1', 'Bea Marlowe'), player('P-2', 'Kit Ashdown')] },
			teamB: { side: 'b', players: [player(OWN, 'Tamsin Vale'), player('P-3', 'Oren Quill')] },
			games: [{ number: 1, teamA: 6, teamB: 11 }]
		}) as unknown as Match;

	/** The notice over one match that needs an answer about these two. */
	async function setupAsking(
		readEarlier = vi.fn(async () => [earlier(FIRST), earlier(SECOND)]),
		online = true
	) {
		const store = memoryStore();
		const send = vi
			.fn<() => Promise<SendOutcome>>()
			.mockResolvedValueOnce({ kind: 'ask', earlier: [earlier(SECOND), earlier(FIRST)] })
			.mockResolvedValue({ kind: 'retry', offline: false });
		const queue = createOfflineQueue({
			store,
			send,
			online: () => true,
			newId: () => `a${++ids}`,
			exclusive: (work) => work()
		});
		await queue.setAccount(EMAIL);
		await queue.add({ own: OWN, body: body('2026-11-11'), form: {} });
		await queue.flush();
		queue.online = online;
		const onopen = vi.fn();
		const screen = await render(QueueNotice, { queue, onfix: vi.fn(), onopen, readEarlier });
		const box = screen.getByTestId('same-teams');
		const yes = screen.getByRole('button', { name: 'Yes, we played again' });
		const no = screen.getByRole('button', { name: "No, it's the same match" });
		return { store, send, queue, onopen, screen, box, yes, no, readEarlier };
	}

	it('asks about the waiting match, with the scores of the ones already there', async () => {
		const { screen, box, yes } = await setupAsking();
		await expect.element(box.getByText('Did you play these teams again?')).toBeVisible();
		await expect.element(box.getByText('Played 11 Nov 2026 · 11-6, 11-8')).toBeVisible();
		const items = box.getByRole('listitem');
		await expect.element(items.nth(0)).toHaveTextContent('11-6 · Waiting for confirmation');
		// The one that No opens comes first.
		await expect
			.element(box.getByRole('link').first())
			.toHaveAttribute('href', `/matches/${SECOND}`);
		await expect.element(yes).toHaveAccessibleDescription(/Played 11 Nov 2026/);
		expect(screen.getByTestId('queue-refused').query()).toBeNull();
		expect(screen.getByTestId('queue-waiting').query()).toBeNull();
	});

	it('works with links alone when the matches can not be read', async () => {
		const { box, yes } = await setupAsking(vi.fn().mockRejectedValue(new Error('No answer.')));
		await expect
			.element(box.getByRole('link', { name: `Match ${SECOND}` }))
			.toHaveAttribute('href', `/matches/${SECOND}`);
		await expect.element(yes).toBeVisible();
	});

	it('reads the matches again once there is a connection', async () => {
		const { queue, box, readEarlier } = await setupAsking(undefined, false);
		await expect.element(box.getByRole('link', { name: `Match ${FIRST}` })).toBeVisible();
		expect(readEarlier).not.toHaveBeenCalled();
		queue.online = true;
		await expect.element(box.getByRole('link', { name: '11-6' }).first()).toBeVisible();
		expect(readEarlier).toHaveBeenCalledOnce();
	});

	it('Yes sends it with the codes, and focus stays in the notice', async () => {
		const { queue, screen, yes, onopen } = await setupAsking();
		await yes.click();
		await vi.waitFor(() => expect(queue.waiting).toHaveLength(1));
		expect(queue.waiting[0].body.separate_from).toEqual([SECOND, FIRST]);
		await expect
			.element(screen.getByRole('heading', { name: 'Matches not sent yet' }))
			.toHaveFocus();
		expect(onopen).not.toHaveBeenCalled();
	});

	it('No deletes it from the device and opens the match already there', async () => {
		const { store, send, no, onopen } = await setupAsking();
		await no.click();
		await vi.waitFor(() => expect(onopen).toHaveBeenCalledWith(SECOND));
		expect(store.all()).toEqual([]);
		expect(send).toHaveBeenCalledOnce();
	});

	it('says when an answer could not be stored, and still asks', async () => {
		const { store, yes, no, screen, onopen } = await setupAsking();
		vi.spyOn(store, 'update').mockRejectedValueOnce(new Error('IndexedDB failed'));
		await yes.click();
		await expect
			.element(
				screen.getByText(
					"Couldn't save your answer on this device. Reload the page, then try again."
				)
			)
			.toHaveFocus();

		vi.spyOn(store, 'update').mockRejectedValueOnce(new Error('IndexedDB failed'));
		await no.click();
		await expect
			.element(
				screen.getByText(
					"Couldn't delete this match from this device. Reload the page, then try again."
				)
			)
			.toHaveFocus();
		expect(onopen).not.toHaveBeenCalled();
		await expect.element(yes).toBeVisible();
	});

	it('shows only the answered question as busy', async () => {
		const { store, send, queue, screen, yes } = await setupAsking();
		send.mockResolvedValueOnce({ kind: 'ask', earlier: [earlier(FIRST)] });
		await queue.add({ own: OWN, body: body('2026-11-12'), form: {} });
		await expect.poll(() => yes.elements().length).toBe(2);
		const stored = Promise.withResolvers<void>();
		vi.spyOn(store, 'update').mockReturnValue(stored.promise);
		await yes.first().click();
		await expect.element(screen.getByRole('button', { name: 'Sending…' })).toBeVisible();
		expect(yes.elements()).toHaveLength(1);
		stored.resolve();
	});

	it('links to a match that is already recorded, with Delete and no Yes', async () => {
		const { queue, screen, goOnline } = await setup(1, {
			kind: 'refused',
			problem: { kind: 'duplicate', message: 'Already there.', fields: {}, code: FIRST }
		});
		goOnline();
		await queue.flush();
		const box = screen.getByTestId('queue-refused');
		await expect.element(box.getByText('This match is already recorded')).toBeVisible();
		await expect
			.element(box.getByRole('link', { name: 'See the match' }))
			.toHaveAttribute('href', `/matches/${FIRST}`);
		await expect.element(box.getByRole('button', { name: 'Delete' })).toBeVisible();
		expect(screen.getByRole('button', { name: 'Yes, we played again' }).query()).toBeNull();
	});
});

describe('QueueNotice: focus and a failed delete', () => {
	const refusedOutcome: SendOutcome = {
		kind: 'refused',
		problem: { kind: 'refused', message: 'No.', fields: {} }
	};

	async function setupRefused(count: number) {
		const store = memoryStore();
		const send = vi.fn(async (): Promise<SendOutcome> => refusedOutcome);
		const queue = createOfflineQueue({
			store,
			send,
			online: () => true,
			newId: () => `r${++ids}`,
			exclusive: (work) => work()
		});
		await queue.setAccount(EMAIL);
		for (let i = 0; i < count; i++) {
			await queue.add({ own: OWN, body: body(`2026-11-1${i + 1}`), form: {} });
		}
		await vi.waitFor(() => expect(queue.refused).toHaveLength(count));
		const screen = await render(QueueNotice, { queue, onfix: vi.fn() });
		return { queue, store, screen };
	}

	it('keeps Send now in place and focused while sending', async () => {
		const store = memoryStore();
		let answer: (outcome: SendOutcome) => void = () => {};
		// The first try fails, so the notice offers Send now. The second answers when the test says.
		const send = vi
			.fn<() => Promise<SendOutcome>>()
			.mockResolvedValueOnce({ kind: 'retry', offline: false })
			.mockImplementation(
				() =>
					new Promise<SendOutcome>((resolve) => {
						answer = resolve;
					})
			);
		const queue = createOfflineQueue({
			store,
			send,
			online: () => true,
			newId: () => `s${++ids}`,
			exclusive: (work) => work()
		});
		await queue.setAccount(EMAIL);
		await queue.add({ own: OWN, body: body('2026-11-11'), form: {} });
		await vi.waitFor(() => expect(queue.reason).toBe('retry'));
		const screen = await render(QueueNotice, { queue, onfix: vi.fn() });

		const button = screen.getByRole('button', { name: 'Send now' });
		await button.click();
		await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
		const element = screen.getByRole('button', { name: 'Sending…' });
		await expect.element(element).toHaveAttribute('aria-disabled', 'true');
		expect(document.activeElement).toBe(element.element());

		// A press while sending does not start another send.
		await element.click({ force: true });
		expect(send).toHaveBeenCalledTimes(2);

		// The text matches the button, not the failed try before it.
		await expect.element(screen.getByText("We're sending it now.")).toBeVisible();
		expect(screen.container.textContent).not.toContain("couldn't send");

		answer({ kind: 'retry', offline: false });
		await expect.element(screen.getByRole('button', { name: 'Send now' })).toBeVisible();
	});

	it('moves focus to the section heading after a Delete', async () => {
		const { screen, queue } = await setupRefused(2);
		const [first] = screen.getByRole('button', { name: 'Delete' }).elements();
		(first as HTMLElement).focus();
		await screen.getByRole('button', { name: 'Delete' }).first().click();
		await vi.waitFor(() => expect(queue.refused).toHaveLength(1));
		const heading = screen.getByRole('heading', { name: 'Matches not sent yet' });
		await expect.element(heading).toHaveFocus();
	});

	it('moves focus to the main area when the last match is deleted, and leaves no tabindex', async () => {
		const main = document.createElement('main');
		main.id = 'main';
		document.body.append(main);
		try {
			const { screen, queue } = await setupRefused(1);
			await screen.getByRole('button', { name: 'Delete' }).click();
			await vi.waitFor(() => expect(queue.unsent).toBe(0));
			await vi.waitFor(() => expect(document.activeElement).toBe(main));
			expect(main.getAttribute('tabindex')).toBe('-1');
			main.blur();
			expect(main.hasAttribute('tabindex')).toBe(false);
		} finally {
			main.remove();
		}
	});

	it('says when a delete failed, keeps the match and the button, and focuses the notice', async () => {
		const { screen, queue, store } = await setupRefused(1);
		vi.spyOn(store, 'remove').mockRejectedValueOnce(new Error('IndexedDB failed'));
		await screen.getByRole('button', { name: 'Delete' }).click();

		const notice = screen.getByText(
			"Couldn't delete this match from this device. Reload the page, then try again."
		);
		await expect.element(notice).toBeVisible();
		await expect.element(notice).toHaveFocus();
		expect(getComputedStyle(notice.element()).outlineStyle).toBe('none');
		expect(queue.refused).toHaveLength(1);
		await expect.element(screen.getByRole('button', { name: 'Delete' })).toBeVisible();

		// Trying again works, and the notice goes with the match.
		await screen.getByRole('button', { name: 'Delete' }).click();
		await expect.element(screen.getByTestId('queue-refused')).not.toBeInTheDocument();
		expect(queue.unsent).toBe(0);
	});
});
