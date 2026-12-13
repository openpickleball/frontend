/**
 * A read of the bell's list that a newer one replaced. The Matches filter waits for `load()` and
 * then takes the list, so its wait may end only once the current list is there.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildCode, type Match, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
import { matchCache } from './cache.svelte.js';
import { fetcherFor } from './filter.js';
import { needsYou } from './needs-you.svelte.js';
import * as services from './services.js';
import { TAMSIN, viewerMatch } from './testing.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	listMyMatches: vi.fn()
}));
const list = vi.mocked(services.listMyMatches);

const match = (n: number) =>
	viewerMatch({}, { code: buildCode('match', String(n).padStart(11, '0')) as MatchCode });
const [OLD, NEW, NEXT] = [match(1), match(2), match(3)];

/** Every read of the list so far, oldest first, each answered by the test. */
let reads: { gives: (items: Match[]) => void; fails: (error: Error) => void }[];
const options = { limit: 20, cache: matchCache };
/** What the Needs you pill on Matches asks for. */
const filter = () => fetcherFor(() => ['needs-you'])(TAMSIN as PlayerCode, 0, options);
const codes = (page: { items: Match[] }) => page.items.map(({ code }) => code);

/** Follows a promise, so a test can say that it has not ended yet. */
function follow<T>(promise: Promise<T>) {
	const state: { ended: boolean; value?: T } = { ended: false };
	void promise.then((value) => Object.assign(state, { ended: true, value }));
	return state;
}
const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
	matchCache.setOwnerSource(() => TAMSIN);
	reads = [];
	list.mockImplementation(
		() =>
			new Promise((resolve, reject) =>
				reads.push({
					gives: (items) => {
						matchCache.rememberAll(items);
						resolve({ items, count: items.length });
					},
					fails: reject
				})
			)
	);
});
afterEach(() => {
	needsYou.reset();
	matchCache.reset();
	vi.resetAllMocks();
});

it('waits for the newer read when the older one lands first', async () => {
	const page = follow(filter());
	void needsYou.refresh();
	expect(reads).toHaveLength(2);
	reads[0].gives([OLD]);
	await settle();
	expect(page.ended).toBe(false);
	reads[1].gives([NEW]);
	await settle();
	expect(page.ended).toBe(true);
	expect(codes(page.value!)).toEqual([NEW.code]);
	expect(needsYou.status).toBe('ready');
});

it('waits through every newer read, also when the older one failed', async () => {
	const page = follow(filter());
	void needsYou.refresh();
	void needsYou.refresh();
	reads[0].fails(new Error('late'));
	await settle();
	reads[1].gives([OLD]);
	await settle();
	expect(page.ended).toBe(false);
	reads[2].gives([NEW]);
	await settle();
	expect(codes(page.value!)).toEqual([NEW.code]);
});

it('gives the current list when the newer read landed first', async () => {
	const page = follow(filter());
	void needsYou.refresh();
	reads[1].gives([NEW]);
	await settle();
	reads[0].gives([OLD]);
	await settle();
	expect(codes(page.value!)).toEqual([NEW.code]);
});

it("does not wait for the next account's list", async () => {
	const page = follow(filter());
	needsYou.reset();
	void needsYou.load();
	reads[0].gives([OLD]);
	await settle();
	expect(page.ended).toBe(true);
	expect(codes(page.value!)).toEqual([]);
});

it("does not give the next account's list to a read of the last one", async () => {
	const page = follow(filter());
	needsYou.reset();
	void needsYou.load();
	reads[1].gives([NEXT]);
	await settle();
	expect(needsYou.matches.map(({ code }) => code)).toEqual([NEXT.code]);
	reads[0].gives([OLD]);
	await settle();
	expect(page.ended).toBe(true);
	expect(codes(page.value!)).toEqual([]);
});

it("does not wait for the next account's list after a refresh either", async () => {
	const page = follow(filter());
	void needsYou.refresh();
	reads[0].gives([OLD]);
	await settle();
	needsYou.reset();
	void needsYou.load();
	reads[1].gives([OLD]);
	await settle();
	expect(page.ended).toBe(true);
	expect(codes(page.value!)).toEqual([]);
});
