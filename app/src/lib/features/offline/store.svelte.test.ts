// Runs in the browser project (the `.svelte.test.ts` name), for a real IndexedDB.
import { afterEach, describe, expect, it } from 'vitest';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { DB_NAME, indexedDbStore, parseQueued } from './store.js';
import type { QueuedMatch } from './types.js';

const CODE = 'M-9QF6-RD2K-X3BP';

// Made-up players. The account keys stand in for hashed emails.
const item = (id: string, account: string, queuedAt: string): QueuedMatch => ({
	id,
	account,
	own: 'P-AAAA-BBBB',
	body: {
		format: 'singles',
		played_on: '2026-11-14',
		team_a: ['P-AAAA-BBBB'],
		team_b: ['P-CCCC-DDDD'],
		games: [{ team_a: 11, team_b: 6 }]
	},
	form: { format: 'singles' },
	queuedAt,
	problem: null
});

afterEach(
	() =>
		new Promise<void>((resolve) => {
			const req = indexedDB.deleteDatabase(DB_NAME);
			req.onsuccess = req.onerror = req.onblocked = () => resolve();
		})
);

describe('indexedDbStore', () => {
	it('keeps matches per account, oldest first, across connections', async () => {
		const store = indexedDbStore();
		await store.put(item('b', 'v1:one', '2026-11-14T10:00:02Z'));
		await store.put(item('a', 'v1:one', '2026-11-14T10:00:01Z'));
		await store.put(item('c', 'v1:two', '2026-11-14T10:00:00Z'));

		const again = indexedDbStore();
		expect((await again.list('v1:one')).map((i) => i.id)).toEqual(['a', 'b']);
		expect((await again.list('v1:two')).map((i) => i.id)).toEqual(['c']);
	});

	it('replaces by id, removes one, and removes one account', async () => {
		const store = indexedDbStore();
		await store.put(item('a', 'v1:one', '2026-11-14T10:00:01Z'));
		await store.put(item('b', 'v1:one', '2026-11-14T10:00:02Z'));
		await store.put(item('c', 'v1:two', '2026-11-14T10:00:03Z'));
		const problem = { kind: 'invalid' as const, message: 'No.', fields: { played_on: ['Bad.'] } };
		await store.put({ ...item('a', 'v1:one', '2026-11-14T10:00:01Z'), problem });
		expect((await store.list('v1:one'))[0].problem).toEqual(problem);

		await store.remove('b');
		expect((await store.list('v1:one')).map((i) => i.id)).toEqual(['a']);

		await store.removeAccount('v1:one');
		expect(await store.list('v1:one')).toEqual([]);
		expect((await store.list('v1:two')).map((i) => i.id)).toEqual(['c']);
	});

	it('changes a match from what is stored now, deletes it, or leaves it', async () => {
		const store = indexedDbStore();
		const a = item('a', 'v1:one', '2026-11-14T10:00:01Z');
		await store.put(a);
		const seen: unknown[] = [];
		await store.update('a', (stored) => {
			seen.push(stored);
			return { ...a, own: 'P-EEEE-FFFF' };
		});
		await store.update('a', (stored) => {
			seen.push(stored?.own);
			return null;
		});
		await store.update('b', (stored) => {
			seen.push(stored);
			return null;
		});
		expect(seen).toEqual([a, 'P-EEEE-FFFF', null]);
		expect((await store.list('v1:one')).map((i) => i.own)).toEqual(['P-EEEE-FFFF']);
		await store.update('a', () => 'remove');
		expect(await store.list('v1:one')).toEqual([]);
	});

	it('keeps that the earlier matches of a question are gone', async () => {
		const store = indexedDbStore();
		const code = buildCode('match', 'MAT1111AAAA') as MatchCode;
		const problem = { kind: 'again' as const, message: 'Asks.', fields: {}, earlier: [code] };
		await store.put({
			...item('a', 'v1:one', '2026-11-14T10:00:01Z'),
			problem: { ...problem, gone: true }
		});
		expect((await store.list('v1:one'))[0].problem).toEqual({ ...problem, gone: true });
	});

	it('keeps that a match was refused as too old, across connections', async () => {
		const problem = {
			kind: 'invalid' as const,
			message: 'No.',
			fields: { played_on: ['Too old.'] },
			tooOld: true as const
		};
		await indexedDbStore().put({ ...item('a', 'v1:one', '2026-11-14T10:00:01Z'), problem });
		expect((await indexedDbStore().list('v1:one'))[0].problem).toStrictEqual(problem);
	});

	it('deletes expired matches of every account and counts them', async () => {
		const store = indexedDbStore();
		await store.put(item('a', 'v1:one', '2026-01-01T10:00:00Z'));
		await store.put(item('b', 'v1:one', '2026-11-14T10:00:00Z'));
		await store.put(item('c', 'v1:two', '2026-01-02T10:00:00Z'));
		await store.put(item('d', 'v1:two', '2026-01-03T10:00:00Z'));
		expect((await store.listAll()).map((i) => i.id)).toEqual(['a', 'c', 'd', 'b']);

		await store.expire([
			{ id: 'a', account: 'v1:one' },
			{ id: 'c', account: 'v1:two' },
			{ id: 'd', account: 'v1:two' }
		]);
		await store.expire([]);
		const again = indexedDbStore();
		expect((await again.listAll()).map((i) => i.id)).toEqual(['b']);
		expect(await again.expiredCount('v1:one')).toBe(1);
		expect(await again.expiredCount('v1:two')).toBe(2);
		expect(await again.expiredCount('v1:three')).toBe(0);

		await again.clearExpired('v1:two');
		expect(await again.expiredCount('v1:two')).toBe(0);
		expect(await again.expiredCount('v1:one')).toBe(1);

		await again.removeAccount('v1:one');
		expect(await again.expiredCount('v1:one')).toBe(0);
	});

	it('rejects when IndexedDB is not there', async () => {
		const store = indexedDbStore(() => undefined);
		await expect(store.put(item('a', 'v1:one', '2026-11-14T10:00:01Z'))).rejects.toThrow();
		await expect(store.list('v1:one')).rejects.toThrow();
	});
});

describe('parseQueued', () => {
	it('drops records that are not queued matches', () => {
		expect(parseQueued(null)).toBeNull();
		expect(parseQueued({ id: 'a' })).toBeNull();
		expect(parseQueued({ ...item('a', 'v1:one', 'x'), problem: { kind: 'other' } })).toBeNull();
		expect(parseQueued(item('a', 'v1:one', 'x'))).toEqual(item('a', 'v1:one', 'x'));
	});

	const withProblem = (fields: object) =>
		parseQueued({
			...item('a', 'v1:one', 'x'),
			problem: { message: 'No.', fields: {}, ...fields }
		});

	it('reads back a question with its codes, and drops what is not a code', () => {
		expect(withProblem({ kind: 'again', earlier: [CODE, 'x', 7] })?.problem).toStrictEqual({
			kind: 'again',
			message: 'No.',
			fields: {},
			earlier: [CODE]
		});
	});

	it.each([{}, { earlier: [] }, { earlier: ['x'] }, { earlier: 'x' }])(
		'a question about no match waits to be sent again: %o',
		(fields) => {
			const read = withProblem({ kind: 'again', ...fields });
			expect(read).not.toBeNull();
			expect(read?.problem).toBeNull();
		}
	);

	it('keeps the code of a match already there only when it is one', () => {
		expect(withProblem({ kind: 'duplicate', code: CODE })?.problem?.code).toBe(CODE);
		expect(withProblem({ kind: 'duplicate', code: '/away' })?.problem).not.toHaveProperty('code');
	});

	it('keeps at most 10 named codes, and only codes', () => {
		const stored = (separate_from: unknown) => {
			const queued = item('a', 'v1:one', 'x');
			return parseQueued({ ...queued, body: { ...queued.body, separate_from } })?.body;
		};
		expect(stored([CODE, 'x', null])?.separate_from).toEqual([CODE]);
		expect(stored('x')?.separate_from).toEqual([]);
		const many = [...'ABCDEFGHJKM'].map((c) => buildCode('match', `MAT1111AAA${c}`));
		expect(stored(many)?.separate_from).toEqual(many.slice(0, 10));
	});

	const problem = { kind: 'invalid', message: 'No.', fields: { played_on: ['Too old.'] } };
	const stored = (tooOld: object) =>
		parseQueued({ ...item('a', 'v1:one', 'x'), problem: { ...problem, ...tooOld } });

	it('keeps the mark of a match that was too old', () => {
		expect(stored({ tooOld: true })?.problem).toStrictEqual({ ...problem, tooOld: true });
	});

	it.each([{}, { tooOld: false }, { tooOld: 'true' }, { tooOld: 1 }, { tooOld: null }])(
		'keeps a problem with no such mark without one: %o',
		(tooOld) => {
			expect(stored(tooOld)?.problem).toStrictEqual(problem);
		}
	);
});
