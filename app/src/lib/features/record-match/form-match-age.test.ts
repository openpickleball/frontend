/**
 * The 30-day limit in the record form's state (frontend#616): which forms check it, when the day
 * is worked out, and what the date field says. Made-up players.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type PlayerCode } from '#lib/domain/index.js';
import { RecordForm, type QueueFn } from './form.svelte.js';
import type { submitMatch } from './service.js';

const code = (random: string) => buildCode('player', random) as PlayerCode;
const TAMSIN = code('4RWN8TQ');
const TOO_OLD = 'A match must be recorded within 30 days of the day it was played.';
const BACKEND = 'A match must be sent to OPEN within 30 days of the date it was played.';
const OUTSIDE = 'Outside the dates.';

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T12:00:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
});

const match = { code: 'M-9QF6-RD2K-X3BP' } as unknown as Match;
const sends = () => vi.fn<typeof submitMatch>(async () => ({ match }));
const organizer = (asksReason: boolean, min = '2026-10-01') => ({
	organizer: { asksReason, dates: { min, max: '2026-12-31', message: OUTSIDE } }
});

/** A singles match Tamsin could send, played on `playedOn`. */
function filled(playedOn: string, options: ConstructorParameters<typeof RecordForm>[1] = {}) {
	const form = new RecordForm(options.organizer ? null : TAMSIN, options);
	form.format = 'singles';
	form.first.code = options.organizer ? TAMSIN : null;
	form.opponents[0].code = code('T6BZ0NQ');
	form.games = [{ a: '11', b: '6' }];
	form.reason = 'The score sheet says so.';
	form.playedOn = playedOn;
	return form;
}

const refusal = (message: string) =>
	new AppError({
		kind: 'validation',
		status: 422,
		code: 'validation_error',
		message: 'The request is not valid.',
		fields: { played_on: [message] }
	});

describe.each([
	['a player', {}],
	['an organizer', organizer(false)]
])('a new match from %s', (_name, options) => {
	it('is sent on day 30', async () => {
		const submit = sends();
		expect(await filled('2026-11-12', options).send(submit)).toEqual({ match });
		expect(submit).toHaveBeenCalledOnce();
	});

	it('is refused on day 31, and nothing is sent or queued', async () => {
		const form = filled('2026-11-11', options);
		const submit = sends();
		const queue = vi.fn<QueueFn>();
		expect(await form.send(submit, queue)).toBeNull();
		expect(form.summary).toEqual([{ key: 'played_on', message: TOO_OLD, target: 'played-on' }]);
		expect(form.errors.played_on).toEqual([TOO_OLD]);
		expect(submit).not.toHaveBeenCalled();
		expect(queue).not.toHaveBeenCalled();
	});

	it('shows it once the date field is left', () => {
		const form = filled('2026-11-11', options);
		expect(form.errors.played_on).toBeUndefined();
		form.touch('played_on');
		expect(form.errors.played_on).toEqual([TOO_OLD]);
	});

	it('is judged again when it is sent, after midnight UTC', async () => {
		vi.setSystemTime(new Date('2026-12-12T23:59:00Z'));
		const form = filled('2026-11-12', options);
		form.touch('played_on');
		expect(form.errors.played_on).toBeUndefined();
		vi.setSystemTime(new Date('2026-12-13T00:01:00Z'));
		const submit = sends();
		expect(await form.send(submit)).toBeNull();
		expect(form.errors.played_on).toEqual([TOO_OLD]);
		expect(submit).not.toHaveBeenCalled();
	});

	it('is judged again when the date field is used, after midnight UTC', () => {
		vi.setSystemTime(new Date('2026-12-12T23:59:00Z'));
		const form = filled('2026-11-12', options);
		vi.setSystemTime(new Date('2026-12-13T00:01:00Z'));
		form.touch('played_on');
		expect(form.errors.played_on).toEqual([TOO_OLD]);
	});

	it('from long ago shows the error, and no hint to check the year', () => {
		const form = filled('0001-01-01', options);
		form.submitted = true;
		expect(form.errors.played_on).toEqual([TOO_OLD]);
		expect(form.dateHint).toBeNull();
	});
});

describe('an organizer adding a match', () => {
	it('sees only the age for a date that is also outside the Event', () => {
		const form = filled('2026-10-31', organizer(false, '2026-11-01'));
		form.submitted = true;
		expect(form.errors.played_on).toEqual([TOO_OLD]);
	});

	it('still sees the Event’s dates for a date that is in time', () => {
		const form = filled('2026-11-30', organizer(false, '2026-12-01'));
		form.submitted = true;
		expect(form.errors.played_on).toEqual([OUTSIDE]);
	});
});

describe.each([
	["a player's correction", { correcting: true }],
	["an organizer's correction", organizer(true)],
	['a settle', { settling: true }]
])('%s', (_name, options) => {
	it('is sent with an old date', async () => {
		const submit = sends();
		expect(await filled('2026-10-02', options).send(submit)).toEqual({ match });
		expect(submit).toHaveBeenCalledOnce();
	});

	it("shows the backend's text at the date when the backend refuses it", async () => {
		const form = filled('2026-10-02', options);
		const submit = vi.fn<typeof submitMatch>().mockRejectedValue(refusal(BACKEND));
		await form.send(submit, undefined, () => null);
		expect(form.errors.played_on).toEqual([BACKEND]);
		expect(form.summary).toEqual([{ key: 'played_on', message: BACKEND, target: 'played-on' }]);
	});
});

describe('a queued match opened to fix', () => {
	it("shows one message about a date that is too old, in the form's words", () => {
		const form = filled('2026-11-11');
		form.showServerErrors({ played_on: [BACKEND] });
		expect(form.errors.played_on).toEqual([TOO_OLD]);
		form.playedOn = '2026-12-01';
		expect(form.errors.played_on).toBeUndefined();
	});

	it('that was refused for something else, and is too old by now, shows both', () => {
		const form = filled('2026-11-11');
		form.showServerErrors({ 'team_b.0': ['No player has this OPEN code.'] });
		expect(form.summary.map((entry) => entry.message)).toEqual([
			TOO_OLD,
			'No player has this OPEN code.'
		]);
	});

	it("keeps the backend's answer about a date the form would take", () => {
		const form = filled('2026-12-01');
		form.showServerErrors({ played_on: [BACKEND] });
		expect(form.errors.played_on).toEqual([BACKEND]);
	});
});

it('keeps an old date from a draft as it is', () => {
	const form = new RecordForm(TAMSIN);
	form.restore(filled('2026-10-02').draft);
	expect(form.playedOn).toBe('2026-10-02');
	expect(form.draft.playedOn).toBe('2026-10-02');
	expect(form.summary).toEqual([]);
});
