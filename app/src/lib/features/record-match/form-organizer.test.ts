/**
 * The form's `organizer` mode (plan `organizer-event-matches`): the first player is a slot like
 * any other, since the member who fills it in need not be in the match.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type PlayerCode } from '#lib/domain/index.js';
import { blankOrganizerDraft, organizerDraft } from './draft.js';
import { REASON_MISSING_MESSAGE, RecordForm } from './form.svelte.js';

const code = (random: string) => buildCode('player', random) as PlayerCode;
const TAMSIN = code('4RWN8TQ');
const OREN = code('9HJD3XK');
const BEA = code('M2CF7YP');
const KIT = code('T6BZ0NQ');
const DATES = { min: '2026-11-02', max: '2026-12-14', message: 'Outside the dates.' };

const match = (overrides: Partial<Match> = {}): Match => ({
	code: buildCode('match', '7QK2H9WD3NF') as Match['code'],
	status: 'confirmed',
	format: 'doubles',
	playedOn: '2026-11-14',
	bestOf: 3,
	scoringType: 'rally',
	gameTarget: 15,
	winBy: 1,
	scoreCap: 17,
	teamA: {
		side: 'a',
		players: [
			{ code: TAMSIN, displayName: 'Tamsin Vale' },
			{ code: OREN, displayName: 'Oren Quill' }
		]
	},
	teamB: {
		side: 'b',
		players: [
			{ code: BEA, displayName: 'Bea Marlowe' },
			{ code: KIT, displayName: 'Kit Ashdown' }
		]
	},
	games: [
		{ number: 1, teamA: 15, teamB: 7 },
		{ number: 2, teamA: 9, teamB: 15 },
		{ number: 3, teamA: 15, teamB: 4 }
	],
	// As a member who played on team B gets it: the form still starts from team A.
	viewerSide: 'b',
	viewerDecision: 'none',
	canDispute: false,
	canWithdrawDispute: false,
	confirmedBySide: null,
	createdAt: '2026-11-14T18:00:00Z',
	event: null,
	club: null,
	sentByApp: null,
	anotherMatch: false,
	voidDispute: null,
	viewerState: 'confirmed',
	...overrides
});

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T12:00:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
});

function form({ asksReason = false } = {}) {
	return new RecordForm(null, { organizer: { asksReason, dates: DATES } });
}
function filled() {
	const one = form();
	one.restore(organizerDraft(match()));
	return one;
}

describe('organizerDraft', () => {
	it('starts from team A, whoever reads the match', () => {
		const draft = organizerDraft(match());
		expect(draft.first).toEqual({ code: TAMSIN, name: 'Tamsin Vale' });
		expect(draft.partner).toEqual({ code: OREN, name: 'Oren Quill' });
		expect(draft.opponents.map((one) => one.code)).toEqual([BEA, KIT]);
		expect(draft.games[1]).toEqual({ a: '9', b: '15' });
		expect(draft).toMatchObject({
			format: 'doubles',
			playedOn: '2026-11-14',
			gameTarget: 15,
			scoringType: 'rally',
			winBy: 1,
			scoreCap: '17'
		});
	});

	it('leaves the slot of a hidden player empty', () => {
		const { teamA } = match();
		const hidden = { code: null, displayName: 'Deleted player' };
		const draft = organizerDraft(
			match({ teamA: { ...teamA, players: [hidden, teamA.players[1]] } })
		);
		expect(draft.first).toEqual({ code: null, name: '' });
		expect(draft.partner.code).toBe(OREN);
	});
});

describe('RecordForm for an organizer', () => {
	it('starts empty, on the date it is given', () => {
		const one = form();
		one.restore(blankOrganizerDraft('2026-12-12'));
		expect(one.input).toMatchObject({ playedOn: '2026-12-12', teamA: [], teamB: [] });
	});

	it('sends the first slot as the first player', async () => {
		const one = filled();
		expect(one.input.teamA).toEqual([TAMSIN, OREN]);
		expect(one.taken).toEqual([TAMSIN, OREN, BEA, KIT]);
		one.remove(one.first);
		one.first.text = code('V8K3M5R');
		expect(one.commit(one.first)).toBe(true);
		const submit = vi.fn(async () => ({ match: match() }));
		await one.send(submit);
		expect(submit).toHaveBeenCalledOnce();
		expect(one.input.teamA).toEqual([code('V8K3M5R'), OREN]);
	});

	it('refuses a player who is already in the first slot', () => {
		const one = filled();
		one.remove(one.partner);
		one.partner.text = TAMSIN;
		expect(one.commit(one.partner)).toBe(false);
		expect(one.partner.error).toBe('This player is already in the match.');
	});

	it('asks for every player by team, and points at the slot', async () => {
		const one = form();
		one.restore(blankOrganizerDraft('2026-12-12'));
		one.games = [{ a: '11', b: '4' }];
		const submit = vi.fn();
		await one.send(submit);
		expect(submit).not.toHaveBeenCalled();
		expect(one.summary).toEqual([
			{ key: 'team_a.0', message: "Add the first team's first player.", target: 'first-player' },
			{ key: 'team_a.1', message: "Add the first team's second player.", target: 'partner' },
			{ key: 'team_b.0', message: "Add the second team's first player.", target: 'opponent-0' },
			{ key: 'team_b.1', message: "Add the second team's second player.", target: 'opponent-1' }
		]);
		one.format = 'singles';
		expect(one.summary.map((entry) => entry.message)).toEqual([
			"Add the first team's player.",
			"Add the second team's player."
		]);
	});

	it('commits a code still being typed in the first slot', async () => {
		const one = filled();
		one.remove(one.first);
		one.first.text = TAMSIN;
		const submit = vi.fn(async () => ({ match: match() }));
		await one.send(submit);
		expect(submit).toHaveBeenCalledOnce();
	});

	it('refuses a date outside the Event, and takes its first day', () => {
		vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
		const one = filled();
		one.touch('played_on');
		expect(one.errors.played_on).toBeUndefined();
		for (const day of [DATES.min, '2026-11-30']) {
			one.playedOn = day;
			expect(one.errors.played_on).toBeUndefined();
		}
		one.playedOn = '2026-11-01';
		expect(one.errors.played_on).toEqual(['Outside the dates.']);
	});

	it('asks for a reason only when it corrects a match', async () => {
		const submit = vi.fn(async () => ({ match: match() }));
		const correction = form({ asksReason: true });
		correction.restore(organizerDraft(match()));
		await correction.send(submit);
		expect(correction.errors.reason).toEqual([REASON_MISSING_MESSAGE]);
		expect(submit).not.toHaveBeenCalled();
		await filled().send(submit);
		expect(submit).toHaveBeenCalledOnce();
	});

	it('never queues, and takes what went wrong from the page', async () => {
		const queue = vi.fn();
		const one = filled();
		const cause = new AppError({
			kind: 'network',
			status: null,
			code: 'network',
			message: 'x',
			fields: {}
		});
		const explain = vi.fn(() => ({ message: 'Look first.', final: true, twoFactorLink: false }));
		const result = await one.send(vi.fn().mockRejectedValue(cause), queue, explain);
		expect(result).toBeNull();
		expect(queue).not.toHaveBeenCalled();
		expect(explain).toHaveBeenCalledExactlyOnceWith(cause);
		expect(one.failure).toEqual({
			kind: 'organizer-change',
			message: 'Look first.',
			final: true,
			twoFactorLink: false
		});
	});

	it('says nothing when the page has nothing to say, such as after Cancel', async () => {
		const one = filled();
		await one.send(vi.fn().mockRejectedValue(new Error('cancelled')), undefined, () => null);
		expect(one.failure).toBeNull();
		expect(one.sending).toBe(false);
	});

	it('still puts a 422 on its field', async () => {
		const one = filled();
		const cause = new AppError({
			kind: 'validation',
			status: 422,
			code: 'validation_error',
			message: 'x',
			fields: { 'team_a.0': ['This player is not active.'] }
		});
		const explain = vi.fn();
		await one.send(vi.fn().mockRejectedValue(cause), undefined, explain);
		expect(one.errors['team_a.0']).toEqual(['This player is not active.']);
		expect(explain).not.toHaveBeenCalled();
		one.remove(one.first);
		expect(one.serverErrors['team_a.0']).toBeUndefined();
	});
});
