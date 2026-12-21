/**
 * Setup for the Simple record form's component tests (frontend#761). Each test file mocks the
 * router with `simple-record-history.svelte.ts`. Made-up players from the mock fixtures only.
 */
import { vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import {
	buildCode,
	todayLocal,
	type Match,
	type MatchCode,
	type PlayerCode
} from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import type { PlayerHit, SearchFn, SearchResult } from '#lib/features/find-players/index.js';
import {
	createDraftStore,
	type Draft,
	type QueueFn,
	type SubmitAnswer,
	type SubmitFn
} from '#lib/features/record-match/index.js';
import { gotos, startAt } from './simple-record-history.svelte.js';
import SimpleRecord from './simple-record.svelte';

/** Made-up players, with the mock fixtures' codes and names. */
const PLAYERS: Record<string, { code: string; name: string }> = {
	tamsin: { code: '4RWN8TQ', name: 'Tamsin Vale' },
	oren: { code: '9HJD3XK', name: 'Oren Quill' },
	bea: { code: 'M2CF7YP', name: 'Bea Marlowe' },
	kit: { code: 'T6BZ0NQ', name: 'Kit Ashdown' }
};
export const code = (key: string) => buildCode('player', PLAYERS[key].code) as PlayerCode;
export const nameOf = (key: string) => PLAYERS[key].name;
export const ME = code('tamsin');
export const RECORDED = buildCode('match', 'REC1111AAAA') as MatchCode;

/** A player as a match names them. */
export const player = (key: string) => ({ code: code(key), displayName: nameOf(key) });

/** A made-up match of the player's, for the recent players. */
export function playedWith(partner: string, ...others: string[]): Match {
	return {
		code: buildCode('match', 'MAT2222BBBB'),
		status: 'pending',
		playedOn: todayLocal(),
		teamA: { side: 'a', players: [player('tamsin'), player(partner)] },
		teamB: { side: 'b', players: others.map(player) },
		games: [{ number: 1, teamA: 11, teamB: 7 }]
	} as unknown as Match;
}

/** What `submitMatch` answers once a match is recorded. */
export const recorded = (matchCode: MatchCode = RECORDED): SubmitAnswer => ({
	match: { code: matchCode } as unknown as Match
});

/** A draft store in memory. */
export function memoryDrafts() {
	const items = new Map<string, string>();
	const store = createDraftStore(() => ({
		getItem: (key) => items.get(key) ?? null,
		setItem: (key, value) => void items.set(key, value),
		removeItem: (key) => void items.delete(key)
	}));
	return { items, store };
}

/** A kept draft with a whole doubles match in it. */
export function fullDraft(overrides: Partial<Draft> = {}): Draft {
	const slot = (key: string) => ({ code: code(key), name: nameOf(key) });
	return {
		format: 'doubles',
		playedOn: todayLocal(),
		gameTarget: 11,
		scoringType: 'side_out',
		winBy: 2,
		scoreCap: '',
		partner: slot('oren'),
		opponents: [slot('bea'), slot('kit')],
		games: [
			{ a: '11', b: '7' },
			{ a: '11', b: '9' }
		],
		...overrides
	};
}

export type Options = {
	draft?: Draft;
	answers?: SubmitAnswer[];
	recent?: () => Promise<Match[]>;
	search?: SearchFn;
	lookup?: (code: PlayerCode) => Promise<SearchResult>;
	queue?: QueueFn;
	fixing?: { id: string; form: unknown; fields: Record<string, string[]> } | null;
	path?: string;
};

/** Signed in as Tamsin at `/record`, with the services standing in. */
export async function openRecord(options: Options = {}) {
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	gotos.length = 0;
	startAt(options.path);
	const drafts = memoryDrafts();
	if (options.draft) drafts.store.write(ME, options.draft);
	const answers = [...(options.answers ?? [])];
	const submit = vi.fn<SubmitFn>(async () => {
		const next = answers.shift();
		if (!next) throw new Error('No answer left');
		return next;
	});
	const onrecorded = vi.fn();
	const onqueued = vi.fn();
	const onsame = vi.fn();
	const screen = await render(SimpleRecord, {
		own: ME,
		fixing: options.fixing ?? null,
		submit,
		queue: options.queue ?? vi.fn<QueueFn>(async () => {}),
		search: options.search ?? (async () => ({ ok: true, items: [] })),
		lookup: options.lookup ?? (async () => ({ ok: true, items: [] })),
		drafts: drafts.store,
		recent: options.recent ?? (async () => []),
		onrecorded,
		onqueued,
		onsame
	});
	return { screen, submit, onrecorded, onqueued, onsame, drafts };
}

/** A search that finds these players for any text. */
export const finds =
	(...hits: PlayerHit[]): SearchFn =>
	async () => ({ ok: true, items: hits });

export const h1 = (name: string) => page.getByRole('heading', { level: 1, name, exact: true });
export const button = (name: string) => page.getByRole('button', { name, exact: true });
export const group = (name: string) => page.getByRole('group', { name, exact: true });
export const radio = (name: string) => page.getByRole('radio', { name, exact: true });
