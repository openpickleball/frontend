// Frontend#570: the form looks up who is behind each typed code, and never waits for it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { parseMatchCode, parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import type { SearchResult } from '#lib/features/find-players/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { blankOrganizerDraft, createDraftStore, type Draft } from '../draft.js';
import type { OrganizerForm } from '../organizer-form.js';
import type { SubmitResult } from '../service.js';
import RecordForm from './record-form.svelte';

function code(key: string): PlayerCode {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === key)!.code);
	if (!parsed.ok) throw new Error('bad fixture code');
	return parsed.value;
}
const tamsin = code('tamsin');
const matchCode = (() => {
	const parsed = parseMatchCode('M-9QF6-RD2K-X3BP');
	if (!parsed.ok) throw new Error('bad code');
	return parsed.value;
})();
const saved = { match: { code: matchCode } } as unknown as SubmitResult;

const NOTE = "We couldn't find a player with this code. Check it with them.";
const PARTNER = 'Your partner: name or OPEN code';
const nobody: SearchResult = { ok: true, items: [] };
const offline: SearchResult = { ok: false, kind: 'offline', retryAfter: null };
const named = (key: string, name: string): SearchResult => ({
	ok: true,
	items: [{ code: code(key), name }]
});

beforeEach(() => session.apply({ status: 'signed_in', email: 'player@example.com' }));
afterEach(() => session.reset());

function memoryDrafts() {
	const items = new Map<string, string>();
	return createDraftStore(() => ({
		getItem: (key) => items.get(key) ?? null,
		setItem: (key, value) => void items.set(key, value),
		removeItem: (key) => void items.delete(key)
	}));
}

/** A lookup whose answers the test gives, by code. */
function heldLookup() {
	const open = new Map<PlayerCode, (result: SearchResult) => void>();
	const lookup = vi.fn(
		(wanted: PlayerCode) => new Promise<SearchResult>((resolve) => open.set(wanted, resolve))
	);
	const answer = async (key: string, result: SearchResult) => {
		open.get(code(key))!(result);
		await new Promise((r) => setTimeout(r, 50));
	};
	const asked = () => lookup.mock.calls.map(([wanted]) => wanted);
	return { lookup, answer, asked };
}

type Screen = Awaited<ReturnType<typeof render>>;

async function addPlayer(screen: Screen, label: string, value: string) {
	await screen.getByLabelText(label).fill(value);
	await screen.getByLabelText(label).element().blur();
}

const note = (screen: Screen) => screen.getByText(NOTE).and(screen.getByRole('paragraph'));

const draftWith = (slots: Partial<Draft>): Draft => {
	const { first, ...blank } = blankOrganizerDraft('2026-01-02');
	expect(first.code).toBeNull();
	return { ...blank, games: [{ a: '11', b: '7' }], ...slots };
};

describe('RecordForm names typed codes', () => {
	it('shows the code, then the name, and keeps it in the draft', async () => {
		const { lookup, answer, asked } = heldLookup();
		const drafts = memoryDrafts();
		const screen = await render(RecordForm, { own: tamsin, onrecorded: vi.fn(), drafts, lookup });
		await addPlayer(screen, PARTNER, code('oren').toLowerCase().replaceAll('-', ''));
		await expect
			.element(screen.getByRole('button', { name: `Remove ${code('oren')}` }))
			.toBeVisible();
		expect(asked()).toEqual([code('oren')]);
		await answer('oren', named('oren', 'Oren Quill'));
		await expect.element(screen.getByRole('button', { name: 'Remove Oren Quill' })).toBeVisible();
		await expect.element(screen.getByTestId('chip-name')).toHaveTextContent('Oren Quill');
		await expect
			.poll(() => drafts.read(tamsin)?.partner)
			.toEqual({ code: code('oren'), name: 'Oren Quill' });
	});

	it('says the name after Enter, and leaves focus where the player went', async () => {
		const { lookup, answer } = heldLookup();
		const screen = await render(RecordForm, {
			own: tamsin,
			onrecorded: vi.fn(),
			drafts: memoryDrafts(),
			lookup
		});
		const region = screen.getByTestId('search-status').nth(1);
		await screen.getByLabelText(PARTNER).fill(code('oren'));
		await userEvent.keyboard('{Enter}');
		await expect.element(region).toHaveTextContent(`Added ${code('oren')}.`);
		const score = screen.getByLabelText("Game 1, your team's points");
		await score.click();
		await answer('oren', named('oren', 'Oren Quill'));
		await expect.element(region).toHaveTextContent(`${code('oren')} is Oren Quill.`);
		await expect.element(score).toHaveFocus();
	});

	it('looks up the kept codes with no name as it opens, and no others', async () => {
		const { lookup, answer, asked } = heldLookup();
		const drafts = memoryDrafts();
		drafts.write(
			tamsin,
			draftWith({
				partner: { code: code('oren'), name: '' },
				opponents: [
					{ code: code('kit'), name: 'Kit Ashdown' },
					{ code: code('bea'), name: '' }
				]
			})
		);
		const screen = await render(RecordForm, { own: tamsin, onrecorded: vi.fn(), drafts, lookup });
		await expect.poll(asked).toEqual([code('oren'), code('bea')]);
		await answer('bea', named('bea', 'Bea Marlowe'));
		await expect.element(screen.getByRole('button', { name: 'Remove Bea Marlowe' })).toBeVisible();
	});

	it('looks up the codes of a queued match the player opens to fix, not the draft it replaces', async () => {
		const { lookup, asked } = heldLookup();
		const drafts = memoryDrafts();
		drafts.write(tamsin, draftWith({ partner: { code: code('rosa'), name: '' } }));
		await render(RecordForm, {
			own: tamsin,
			onrecorded: vi.fn(),
			drafts,
			lookup,
			fixing: {
				form: draftWith({ partner: { code: code('oren'), name: '' } }),
				fields: { played_on: ['Check the date.'] }
			}
		});
		await expect.poll(asked).toEqual([code('oren')]);
	});

	it("names every slot of an organizer's form", async () => {
		const { lookup, asked } = heldLookup();
		const organizer: OrganizerForm = {
			asksReason: false,
			dates: { min: '2026-01-01', max: '2026-01-02', message: 'Not a day of this event.' },
			draft: {
				...draftWith({ partner: { code: code('oren'), name: '' } }),
				first: { code: tamsin, name: '' }
			},
			playerNotes: [],
			submitNote: '',
			send: vi.fn(),
			explain: () => null
		};
		const screen = await render(RecordForm, { organizer, onrecorded: vi.fn(), lookup });
		await expect.poll(asked).toEqual([tamsin, code('oren')]);
		await addPlayer(screen, 'Second team, first player: name or OPEN code', code('kit'));
		await addPlayer(screen, 'Second team, second player: name or OPEN code', code('bea'));
		expect(asked()).toEqual([tamsin, code('oren'), code('kit'), code('bea')]);
	});

	it('looks up nobody in a correction or a settle', async () => {
		const { lookup } = heldLookup();
		const draft = draftWith({
			partner: { code: code('oren'), name: '' },
			opponents: [
				{ code: code('kit'), name: '' },
				{ code: code('bea'), name: '' }
			]
		});
		const onrecorded = vi.fn();
		const correction = await render(RecordForm, {
			own: tamsin,
			onrecorded,
			lookup,
			correcting: { code: matchCode, draft }
		});
		window.dispatchEvent(new Event('online'));
		await correction.unmount();
		await render(RecordForm, {
			own: tamsin,
			onrecorded,
			lookup,
			settling: { code: matchCode, draft, name: 'Tamsin Vale' }
		});
		window.dispatchEvent(new Event('online'));
		expect(lookup).not.toHaveBeenCalled();

		// The same form, recording, does ask.
		const drafts = memoryDrafts();
		drafts.write(tamsin, draft);
		await render(RecordForm, { own: tamsin, onrecorded, drafts, lookup });
		await expect.poll(() => lookup.mock.calls.length).toBe(3);
	});
});

describe('RecordForm with a code nobody has', () => {
	it('keeps the code with a note that does not stop the match', async () => {
		const { lookup, answer } = heldLookup();
		const submit = vi.fn().mockResolvedValue(saved);
		const screen = await render(RecordForm, {
			own: tamsin,
			onrecorded: vi.fn(),
			drafts: memoryDrafts(),
			submit,
			lookup
		});
		await screen.getByRole('radio', { name: 'Singles' }).click();
		await addPlayer(screen, 'Your opponent: name or OPEN code', code('kit'));
		await answer('kit', nobody);
		await expect.element(note(screen)).toBeVisible();

		// With another error on the form, the note is not in the summary.
		await screen.getByRole('button', { name: 'Record and confirm score' }).click();
		const summary = screen.getByRole('alert').first();
		await expect.element(summary).toMatchTextContent('Fix 1 thing to record this match');
		await expect.element(summary).not.toMatchTextContent("couldn't find a player");

		await screen.getByLabelText("Game 1, your team's points").fill('11');
		await screen.getByLabelText("Game 1, opponents' points").fill('7');
		await screen.getByRole('button', { name: 'Record and confirm score' }).click();
		await vi.waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
		expect(submit.mock.calls[0][0].teamB).toEqual([code('kit')]);
	});
});

describe('RecordForm when the lookup fails', () => {
	it('shows the code alone, and asks once more when the device is back online', async () => {
		const { lookup, answer, asked } = heldLookup();
		const screen = await render(RecordForm, {
			own: tamsin,
			onrecorded: vi.fn(),
			drafts: memoryDrafts(),
			lookup
		});
		await addPlayer(screen, PARTNER, code('oren'));
		await answer('oren', offline);
		await expect
			.element(screen.getByRole('button', { name: `Remove ${code('oren')}` }))
			.toBeVisible();
		await expect.element(note(screen)).not.toBeInTheDocument();
		await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
		expect(asked()).toEqual([code('oren')]);

		window.dispatchEvent(new Event('online'));
		expect(asked()).toEqual([code('oren'), code('oren')]);
		await answer('oren', named('oren', 'Oren Quill'));
		await expect.element(screen.getByRole('button', { name: 'Remove Oren Quill' })).toBeVisible();
		window.dispatchEvent(new Event('online'));
		expect(asked()).toHaveLength(2);
	});
});

describe('RecordForm with an answer that comes too late', () => {
	/** A singles match that waits only for its opponent's name. */
	async function waiting(submit: () => Promise<SubmitResult>, onqueued?: () => void) {
		const held = heldLookup();
		const drafts = memoryDrafts();
		const onrecorded = vi.fn();
		const queue = vi.fn().mockResolvedValue(undefined);
		const screen = await render(RecordForm, {
			own: tamsin,
			onrecorded,
			onqueued,
			queue,
			submit,
			drafts,
			lookup: held.lookup
		});
		await screen.getByRole('radio', { name: 'Singles' }).click();
		await addPlayer(screen, 'Your opponent: name or OPEN code', code('kit'));
		await screen.getByLabelText("Game 1, your team's points").fill('11');
		await screen.getByLabelText("Game 1, opponents' points").fill('7');
		const record = () => screen.getByRole('button', { name: 'Record and confirm score' }).click();
		return { ...held, screen, drafts, onrecorded, queue, record };
	}

	it('records without waiting, and the name does not bring the draft back', async () => {
		const { drafts, onrecorded, record, answer, asked } = await waiting(async () => saved);
		await record();
		await vi.waitFor(() => expect(onrecorded).toHaveBeenCalled());
		expect(asked()).toEqual([code('kit')]);
		await answer('kit', named('kit', 'Kit Ashdown'));
		expect(drafts.read(tamsin)).toBeNull();
	});

	it('queues without waiting, and the name does not bring the draft back', async () => {
		const onqueued = vi.fn();
		const { drafts, queue, record, answer, asked } = await waiting(() => {
			throw new AppError({
				kind: 'network',
				status: 0,
				code: 'network_error',
				message: 'No connection.',
				fields: {}
			});
		}, onqueued);
		await record();
		await vi.waitFor(() => expect(onqueued).toHaveBeenCalled());
		expect(queue.mock.calls[0][0].teamB).toEqual([code('kit')]);
		expect(asked()).toEqual([code('kit')]);
		await answer('kit', named('kit', 'Kit Ashdown'));
		expect(drafts.read(tamsin)).toBeNull();
	});

	it('drops it when the form has gone', async () => {
		const { screen, drafts, answer, asked } = await waiting(async () => saved);
		await screen.unmount();
		expect(asked()).toEqual([code('kit')]);
		await answer('kit', named('kit', 'Kit Ashdown'));
		window.dispatchEvent(new Event('online'));
		expect(asked()).toEqual([code('kit')]);
		expect(drafts.read(tamsin)?.opponents[0]).toEqual({ code: code('kit'), name: '' });
	});

	it('drops it when another account has signed in', async () => {
		const { screen, drafts, answer, asked } = await waiting(async () => saved);
		session.apply({ status: 'signed_in', email: 'kit@example.com' });
		expect(asked()).toEqual([code('kit')]);
		await answer('kit', named('kit', 'Kit Ashdown'));
		await expect
			.element(screen.getByRole('button', { name: `Remove ${code('kit')}` }))
			.toBeVisible();
		expect(drafts.read(tamsin)?.opponents[0]).toEqual({ code: code('kit'), name: '' });
	});
});
