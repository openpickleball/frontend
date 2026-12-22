import { describe, expect, it } from 'vitest';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import type { VoidDispute } from '#lib/domain/index.js';
import { actionProblem } from './action-problem.js';
import { matchTag } from './format.js';
import {
	disputeCopy,
	hasActions,
	leadsToMatches,
	matchStatusCopy,
	panelTone,
	statusInfo,
	withdrawCopy,
	type PanelAction
} from './status.js';
import { sampleMatch, viewerMatch, voidedMatch } from './testing.js';

// What the status panel says about a voided match whose void can be, is or was disputed (plan
// `void-disputes`). The sentences are the plan's table, in its order.
const UNTIL = '10 Jan 2027';
const open: Partial<VoidDispute> = { open: true, endsOn: '2027-01-11', canDisputeUntil: null };
const copyOf = (dispute: Partial<VoidDispute>) => matchStatusCopy(voidedMatch(dispute));

const ROWS: [string, Partial<VoidDispute>, string, PanelAction[]][] = [
	[
		'upheld',
		{ outcome: 'upheld', mine: 'closed', canDisputeUntil: null },
		"The void was disputed, and the event's organizer kept it.",
		[]
	],
	[
		'restored',
		{ outcome: 'restored', mine: 'closed', canDisputeUntil: null },
		"The void was disputed, and the event's organizer restored the match. It's recorded again as a new match, with a new code.",
		[]
	],
	[
		'corrected',
		{ outcome: 'corrected', mine: 'none', canDisputeUntil: null },
		"The void was disputed, and the event's organizer recorded the right result as a new match, with a new code. If you're in it, it's in your matches.",
		[]
	],
	[
		'expired',
		{ outcome: 'expired', mine: 'withdrawn', canDisputeUntil: null },
		"The void was disputed, but the organizer didn't settle it in time, so the match stays voided.",
		[]
	],
	[
		'open, and mine',
		{ ...open, mine: 'open' },
		"You disputed this void. The match stays voided and doesn't count meanwhile. For some event matches, the event's organizer can settle it until 11 Jan 2027.",
		['withdraw-void']
	],
	[
		'open, and mine withdrawn',
		{ ...open, mine: 'withdrawn' },
		"You withdrew your dispute, but another player still disputes this void. For some event matches, the event's organizer can settle it until 11 Jan 2027.",
		[]
	],
	[
		'open, and I can join it',
		{ ...open, canDisputeUntil: '2027-01-10' },
		`A player disputed this void. The match stays voided meanwhile. For some event matches, the event's organizer can settle it until 11 Jan 2027. You can dispute it too until ${UNTIL}.`,
		['dispute-void']
	],
	[
		'open, and my time is over',
		open,
		"A player disputed this void. The match stays voided meanwhile. For some event matches, the event's organizer can settle it until 11 Jan 2027.",
		[]
	],
	[
		'not disputed, and I can',
		{},
		`The event's organizer voided this match, so it doesn't count. If that's wrong, you can dispute the void until ${UNTIL}.`,
		['dispute-void']
	],
	[
		'withdrawn by everyone',
		{ mine: 'withdrawn', canDisputeUntil: null },
		"You withdrew your dispute, so you can't dispute this void again. The match stays voided.",
		[]
	],
	[
		'not disputed, and the time is over',
		{ canDisputeUntil: null },
		"This match was voided, so it doesn't count towards anyone's history.",
		[]
	]
];

describe('the status panel of a voided match', () => {
	it.each(ROWS)('reads %s', (_, dispute, text, actions) => {
		expect(copyOf(dispute)).toEqual({ title: 'Voided', text, actions });
	});

	it('reads as before when the API sends no void dispute', () => {
		const copy = matchStatusCopy(viewerMatch({}, { status: 'voided' }));
		expect(copy).toEqual({ title: 'Voided', text: ROWS.at(-1)![2], actions: [] });
	});

	it('tells a member who did not play only that a player disputed it', () => {
		const match = voidedMatch(open, { viewerSide: null });
		expect(matchStatusCopy(match).text).toMatch(/^A player disputed this void\./);
		expect(matchStatusCopy(match).actions).toEqual([]);
	});

	it('leads to the matches for a restored or corrected one, and only its players', () => {
		for (const outcome of ['restored', 'corrected'] as const) {
			expect(leadsToMatches(voidedMatch({ outcome }))).toBe(true);
			expect(leadsToMatches(voidedMatch({ outcome }, { viewerSide: null }))).toBe(false);
		}
		for (const outcome of ['upheld', 'expired', null] as const) {
			expect(leadsToMatches(voidedMatch({ outcome }))).toBe(false);
		}
		expect(leadsToMatches(sampleMatch())).toBe(false);
	});

	it('has the disputed edge only while a dispute is open, and Dispute alone asks for nothing', () => {
		expect(panelTone(voidedMatch({ ...open, mine: 'open' }))).toBe('disputed');
		expect(panelTone(voidedMatch(open))).toBe('disputed');
		expect(panelTone(voidedMatch())).toBe('plain');
		expect(panelTone(voidedMatch({ outcome: 'upheld' }))).toBe('plain');
		expect(hasActions(voidedMatch())).toBe(false);
	});

	it('keeps the Voided tag while a dispute is open', () => {
		expect(matchTag(voidedMatch({ ...open, mine: 'open' })).label).toBe('Voided');
	});

	it('explains how an open dispute ends, and nothing once none is open', () => {
		expect(statusInfo(voidedMatch(open))).toEqual({
			label: 'What does disputed void mean?',
			terms: [
				{
					term: 'Disputed void',
					text: "If the event's organizer doesn't settle the dispute by 11 Jan 2027, the void stands."
				}
			]
		});
		expect(statusInfo(voidedMatch())).toBeNull();
		expect(statusInfo(voidedMatch({ outcome: 'expired' }))).toBeNull();
	});
});

describe('the dialogs of a void dispute', () => {
	it('says before a dispute that the match stays voided and that it works once', () => {
		expect(disputeCopy(voidedMatch())).toEqual({
			title: 'Dispute this void?',
			description:
				"This says the match shouldn't have been voided. The match stays voided meanwhile. For some event matches, the event's organizer can settle the dispute. You can withdraw your dispute later, but you can only dispute a void once.",
			action: 'Dispute void'
		});
	});

	it('says first that a withdrawn dispute is final', () => {
		expect(withdrawCopy(voidedMatch({ ...open, mine: 'open' }))).toBe(
			"You can't dispute this void again after you withdraw. The match stays voided. If another player disputes the void too, their dispute stays open."
		);
		expect(withdrawCopy(viewerMatch({ decision: 'dispute' }, { status: 'disputed' }))).toBe(
			"You can't dispute this match again after you withdraw. If no other player still disputes it, the match goes back to how it was before your dispute."
		);
	});
});

describe('why a void dispute did not go through', () => {
	const refused = (kind: AppErrorKind) =>
		new AppError({ kind, status: 409, code: kind, message: 'From the API.', fields: {} });

	it('says so in its own words, never in those of a score', () => {
		expect(actionProblem(refused('conflict'), 'dispute-void')).toBe(
			"You can't dispute this void now. The time to dispute it may be over, or a dispute of it was already settled."
		);
		expect(actionProblem(refused('conflict'), 'withdraw-void')).toBe(
			"There's no dispute of yours to withdraw on this void now. It may have been settled already."
		);
		expect(actionProblem(refused('not_found'), 'dispute-void')).toBe(
			'You can only dispute the void of a match you played in.'
		);
		expect(actionProblem(refused('not_found'), 'withdraw-void')).toBe(
			'You can only withdraw a dispute on a match you played in.'
		);
		expect(actionProblem(new Error('x'), 'dispute-void')).toBe(
			"We couldn't dispute the void. Try again."
		);
		expect(actionProblem(new Error('x'), 'withdraw-void')).toBe(
			"We couldn't withdraw your dispute. Try again."
		);
	});
});
