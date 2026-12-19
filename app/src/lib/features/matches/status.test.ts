import { describe, expect, it } from 'vitest';
import {
	CORRECT_APP_NOTE,
	CORRECT_CLUB_DISPUTE,
	CORRECT_CLUB_NOTE,
	CORRECT_EVENT_NOTE,
	DISPUTE_ENDS,
	DISPUTE_ENDS_EVENT,
	HOLD_ENDS,
	HOLD_WHY,
	canCorrect,
	canDisputeConfirmed,
	disputeCopy,
	disputeLabel,
	disputeSectionText,
	hasActions,
	matchStatusCopy,
	panelIsQuiet,
	panelTone,
	statusInfo,
	VOUCH_MEANS,
	VOUCH_MEANS_ORGANIZER
} from './status.js';
import * as statusModule from './status.js';
import { kit, privatePlayer, sampleMatch, team, viewerMatch } from './testing.js';

/** A made-up Event and Club for the tests. */
const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const CLUB = { code: 'C-TEST-0001', name: 'Test Court Club' };

describe('matchStatusCopy', () => {
	it('offers Confirm, then Correct, then Dispute on a pending match the player can correct', () => {
		expect(matchStatusCopy(viewerMatch()).actions).toEqual(['confirm', 'correct', 'dispute']);
	});

	it('offers Confirm, then Dispute on a pending match the player has to confirm but cannot correct', () => {
		for (const overrides of [
			{ event: EVENT },
			{ club: CLUB },
			{ teamB: team('b', privatePlayer, kit) }
		]) {
			expect(matchStatusCopy(viewerMatch({}, overrides)).actions).toEqual(['confirm', 'dispute']);
		}
	});

	it('offers Confirm and Correct, no Dispute, on a pending match after the player withdrew', () => {
		// A withdrawn dispute is still their one dispute: the backend ignores a second one.
		const copy = matchStatusCopy(viewerMatch({ decision: 'withdraw' }));
		expect(copy.title).toBe('Is this the right score?');
		expect(copy.actions).toEqual(['confirm', 'correct']);
		expect(copy.text).toContain(
			"You withdrew your dispute, so you can't dispute this match again."
		);
		expect(copy.text).not.toContain('If the score is wrong, dispute it.');
	});

	it('offers Withdraw on a disputed match the player disputed', () => {
		const copy = matchStatusCopy(viewerMatch({ decision: 'dispute' }, { status: 'disputed' }));
		expect(copy.title).toBe('Disputed');
		expect(copy.text).toMatch(/^You disputed this match,/);
		expect(copy.actions).toEqual(['withdraw', 'correct']);
	});

	it('offers only Correct on a disputed match someone else disputed', () => {
		for (const decision of ['none', 'confirm', 'withdraw'] as const) {
			const copy = matchStatusCopy(viewerMatch({ decision }, { status: 'disputed' }));
			expect(copy.title).toBe('Disputed');
			expect(copy.actions).toEqual(['correct']);
		}
	});

	it('offers no new place to dispute a match another player disputes, though the API allows one', () => {
		const match = viewerMatch({ a: true, decision: 'confirm' }, { status: 'disputed' });
		expect(match.canDispute).toBe(true);
		expect(matchStatusCopy(match).actions).toEqual(['correct']);
		expect(canDisputeConfirmed(match)).toBe(false);
	});

	it('offers Withdraw by the answer alone, whatever the latest decision', () => {
		const match = viewerMatch(
			{ decision: 'confirm' },
			{ status: 'disputed', canWithdrawDispute: true }
		);
		const copy = matchStatusCopy(match);
		expect(copy.text).toMatch(/^You disputed this match,/);
		expect(copy.actions).toContain('withdraw');
		expect(matchStatusCopy(match, { vouched: true }).text).toMatch(/^You disputed this match,/);
	});

	it('offers nothing for a match the player is not in', () => {
		for (const status of ['pending', 'confirmed', 'disputed', 'voided'] as const) {
			expect(matchStatusCopy(sampleMatch({ status })).actions).toEqual([]);
		}
	});

	it('offers nothing on a confirmed or voided match with no disputed void, whatever the decision', () => {
		for (const status of ['confirmed', 'voided'] as const) {
			for (const decision of ['none', 'confirm', 'dispute', 'withdraw'] as const) {
				expect(matchStatusCopy(viewerMatch({ decision }, { status })).actions).toEqual([]);
			}
		}
	});

	it('says who settles a dispute and how it ends, with no moderator and no date', () => {
		for (const text of [DISPUTE_ENDS, DISPUTE_ENDS_EVENT]) {
			expect(text).toMatch(/every player who disputed the match withdraws/);
			expect(text).toMatch(/voided/);
			expect(text).not.toMatch(/moderator/i);
			expect(text).not.toMatch(/\d/);
		}
	});

	it('leaves the organizer out of a dispute on a match with no event', () => {
		expect(DISPUTE_ENDS).not.toMatch(/organizer/i);
	});

	it("says the event's organizer can settle only some event matches", () => {
		expect(DISPUTE_ENDS_EVENT).toMatch(
			/For some event matches, the event's organizer can also settle it/
		);
	});

	it('says one sentence, with no em dashes, and never says moderator', () => {
		for (const status of ['pending', 'confirmed', 'disputed', 'voided'] as const) {
			for (const decision of ['none', 'confirm', 'dispute', 'withdraw'] as const) {
				for (const sides of [{}, { a: true }, { b: true }, { a: true, b: true }]) {
					for (const hold of [undefined, { vouched: false }, { vouched: true }]) {
						const copy = matchStatusCopy(viewerMatch({ ...sides, decision }, { status }), hold);
						const all = [copy.title, copy.text].join(' ');
						// The longer explanations go in info popovers (frontend#285).
						expect(copy.text.match(/[.?!](\s|$)/g)).toHaveLength(1);
						expect(all).not.toContain('—');
						expect(all).not.toMatch(/moderator/i);
					}
				}
			}
		}
	});
});

describe('a confirmed report that waits for her team', () => {
	const report = (sides = {}, overrides = {}) =>
		viewerMatch(
			{ b: true, ...sides },
			{ status: 'confirmed', viewerState: 'needs-you', ...overrides }
		);

	it('asks for the score, says what the rating waits for, and offers only Confirm', () => {
		expect(matchStatusCopy(report())).toEqual({
			title: 'Is this the right score?',
			text: 'The other team confirmed this score, and the match is rated once your team does too.',
			actions: ['confirm']
		});
		expect(matchStatusCopy(report({ b: false })).text).toBe(
			'The match is rated once a player on each team confirms this score.'
		);
	});

	it('shows its panel as something to do, and keeps Dispute under Details', () => {
		expect(panelIsQuiet(report())).toBe(false);
		expect(hasActions(report())).toBe(true);
		expect(panelTone(report())).toBe('action');
		expect(canDisputeConfirmed(report())).toBe(true);
	});

	it('offers Confirm and the vouch while it is held', () => {
		const copy = matchStatusCopy(report(), { vouched: false });
		expect(copy.title).toBe('On hold');
		expect(copy.actions).toEqual(['confirm', 'vouch']);
	});

	it('is quiet and offers nothing in any other state, as from an older backend', () => {
		const older = report({}, { viewerState: 'confirmed' });
		expect(panelIsQuiet(older)).toBe(true);
		expect(matchStatusCopy(older).title).toBe('Confirmed');
		expect(matchStatusCopy(older).actions).toEqual([]);
	});

	it.each([
		['an Event', { event: EVENT }],
		['a Club', { club: CLUB }],
		['an app', { sentByApp: { name: 'Marigold Match Desk' } }]
	])('offers no Confirm on a held match with %s', (_name, source) => {
		const match = report({}, source);
		expect(matchStatusCopy(match).actions).toEqual([]);
		expect(matchStatusCopy(match, { vouched: false }).actions).toEqual(['vouch']);
		expect(panelIsQuiet(match)).toBe(true);
	});
});

describe('matchStatusCopy for a held match', () => {
	it('reads On hold on a confirmed match, says why in one sentence, and offers a vouch', () => {
		const copy = matchStatusCopy(
			viewerMatch({ a: true, b: true, decision: 'confirm' }, { status: 'confirmed' }),
			{ vouched: false }
		);
		expect(copy.title).toBe('On hold');
		expect(copy.text).toBe(
			"Another match has the same teams and date but other scores, so this one doesn't count yet."
		);
		expect(copy.actions).toEqual(['vouch']);
	});

	it('says the team vouched and offers nothing more once it has', () => {
		const copy = matchStatusCopy(viewerMatch({}, { status: 'confirmed' }), { vouched: true });
		expect(copy.title).toBe('On hold');
		expect(copy.text).toBe(
			'Your team vouched for this match, and the hold ends once the others vouch too.'
		);
		expect(copy.actions).toEqual([]);
	});

	it('keeps Confirm, Correct and Dispute on a pending match the player has to confirm, then Vouch', () => {
		const copy = matchStatusCopy(viewerMatch(), { vouched: false });
		expect(copy.title).toBe('On hold');
		expect(copy.actions).toEqual(['confirm', 'correct', 'dispute', 'vouch']);
		const withdrawn = matchStatusCopy(viewerMatch({ decision: 'withdraw' }), { vouched: true });
		expect(withdrawn.actions).toEqual(['confirm', 'correct']);
	});

	it('words the vouch for a member of the event organizer, who has no team in the match', () => {
		const match = sampleMatch({ status: 'confirmed' });
		const before = matchStatusCopy(match, { vouched: false });
		expect(before.actions).toEqual(['vouch']);
		const after = matchStatusCopy(match, { vouched: true });
		expect(after.text).toMatch(/^Your organizer vouched for this match,/);
		expect(after.actions).toEqual([]);
	});

	it('keeps the dispute title on a disputed match and says it is on hold too', () => {
		const copy = matchStatusCopy(viewerMatch({ decision: 'dispute' }, { status: 'disputed' }), {
			vouched: false
		});
		expect(copy.title).toBe('Disputed');
		expect(copy.text).toBe("You disputed this match, and it's also on hold.");
		expect(copy.actions).toEqual(['withdraw', 'vouch', 'correct']);
	});

	it('ignores a hold on a voided match', () => {
		const voided = viewerMatch({}, { status: 'voided' });
		expect(matchStatusCopy(voided, { vouched: false })).toEqual(matchStatusCopy(voided));
	});

	it('never names the other match and promises no date', () => {
		for (const text of [HOLD_WHY, HOLD_ENDS]) {
			expect(text).toMatch(/another match|the newer of the two|the other/i);
			expect(text).not.toMatch(/\d/);
			expect(text).not.toMatch(/M-/);
		}
	});
});

describe('hasActions', () => {
	it('is true only when the panel offers a button', () => {
		expect(hasActions(viewerMatch())).toBe(true);
		expect(hasActions(viewerMatch({ decision: 'dispute' }, { status: 'disputed' }))).toBe(true);
		expect(hasActions(viewerMatch({ decision: 'withdraw' }, { status: 'disputed' }))).toBe(false);
		expect(hasActions(viewerMatch({ a: true, decision: 'confirm' }))).toBe(false);
		expect(hasActions(viewerMatch({ a: true, decision: 'confirm' }), { vouched: false })).toBe(
			true
		);
		expect(hasActions(viewerMatch({ a: true, decision: 'confirm' }), { vouched: true })).toBe(
			false
		);
	});
});

describe('correcting a match', () => {
	it('offers Correct on a pending or disputed match the player is in', () => {
		expect(canCorrect(viewerMatch())).toBe(true);
		expect(canCorrect(viewerMatch({ a: true, decision: 'confirm' }))).toBe(true);
		expect(canCorrect(viewerMatch({ decision: 'dispute' }, { status: 'disputed' }))).toBe(true);
	});

	it('offers no Correct on a confirmed or voided match, or to someone not in it', () => {
		expect(canCorrect(viewerMatch({}, { status: 'confirmed' }))).toBe(false);
		expect(canCorrect(viewerMatch({}, { status: 'voided' }))).toBe(false);
		for (const status of ['pending', 'disputed'] as const) {
			expect(canCorrect(sampleMatch({ status }))).toBe(false);
		}
	});

	it('offers no Correct when a player is private, since a correction must name every player', () => {
		const match = viewerMatch();
		const hidden = {
			...match,
			teamB: {
				...match.teamB,
				players: [{ code: null, displayName: 'Private player' }, ...match.teamB.players.slice(1)]
			}
		};
		expect(canCorrect(hidden)).toBe(false);
		expect(matchStatusCopy(hidden).actions).not.toContain('correct');
	});

	it('offers no Correct on a match with an event, a club or both', () => {
		for (const status of ['pending', 'disputed'] as const) {
			for (const where of [
				{ event: EVENT, club: null },
				{ event: null, club: CLUB },
				{ event: EVENT, club: CLUB }
			]) {
				const match = viewerMatch({ decision: 'none' }, { status, ...where });
				expect(canCorrect(match)).toBe(false);
				expect(matchStatusCopy(match).actions).not.toContain('correct');
			}
		}
	});

	it('offers no Correct on a match an app sent, with a name or without', () => {
		for (const status of ['pending', 'disputed'] as const) {
			for (const name of ['Marigold Match Desk', '']) {
				const match = viewerMatch({}, { status, sentByApp: { name } });
				expect(canCorrect(match)).toBe(false);
				expect(matchStatusCopy(match).actions).not.toContain('correct');
			}
		}
		expect(matchStatusCopy(viewerMatch({}, { sentByApp: { name: '' } })).actions).toEqual([
			'confirm',
			'dispute'
		]);
	});

	it('offers Correct on a match with neither an event nor a club', () => {
		expect(canCorrect(viewerMatch({}, { event: null, club: null }))).toBe(true);
	});

	it('offers Correct on a pending match waiting on the other team', () => {
		const copy = matchStatusCopy(viewerMatch({ a: true, decision: 'confirm' }));
		expect(copy.title).toBe('Waiting for the other team');
		expect(copy.actions).toEqual(['correct']);
	});

	it('does not count a correction alone as something the player has to do', () => {
		expect(hasActions(viewerMatch({ a: true, decision: 'confirm' }))).toBe(false);
		expect(hasActions(viewerMatch({ decision: 'none' }, { status: 'disputed' }))).toBe(false);
		expect(hasActions(viewerMatch())).toBe(true);
	});
});

describe('panelTone', () => {
	it('is disputed for a disputed match, held or not', () => {
		const disputed = viewerMatch({ decision: 'dispute' }, { status: 'disputed' });
		expect(panelTone(disputed)).toBe('disputed');
		expect(panelTone(disputed, { vouched: false })).toBe('disputed');
	});

	it('is held for a match on hold that is not disputed or voided', () => {
		expect(panelTone(viewerMatch(), { vouched: true })).toBe('held');
		expect(panelTone(viewerMatch({}, { status: 'confirmed' }), { vouched: false })).toBe('held');
		expect(panelTone(viewerMatch({}, { status: 'voided' }), { vouched: false })).toBe('plain');
	});

	it('is action when the player has a step to take, and plain otherwise', () => {
		expect(panelTone(viewerMatch())).toBe('action');
		expect(panelTone(viewerMatch({ a: true, decision: 'confirm' }))).toBe('plain');
		expect(panelTone(viewerMatch({ a: true, b: true }, { status: 'confirmed' }))).toBe('plain');
	});
});

describe('panelIsQuiet', () => {
	it('is true only for a confirmed match that is not on hold', () => {
		const confirmed = viewerMatch({ a: true, b: true }, { status: 'confirmed' });
		expect(panelIsQuiet(confirmed)).toBe(true);
		expect(panelIsQuiet(confirmed, { vouched: true })).toBe(false);
		for (const status of ['pending', 'disputed', 'voided'] as const) {
			expect(panelIsQuiet(viewerMatch({}, { status }))).toBe(false);
		}
	});
});

describe('statusInfo', () => {
	it('explains how a dispute ends on a disputed match', () => {
		const info = statusInfo(viewerMatch({}, { status: 'disputed' }));
		expect(info?.label).toBe('What does disputed mean?');
		expect(info?.terms).toEqual([{ term: 'Disputed', text: DISPUTE_ENDS }]);
	});

	it('picks the dispute text by whether the match has an event', () => {
		const text = (overrides: Parameters<typeof viewerMatch>[1]) =>
			statusInfo(viewerMatch({}, { status: 'disputed', ...overrides }))?.terms[0].text;
		expect(text({ event: EVENT })).toBe(DISPUTE_ENDS_EVENT);
		expect(text({ event: EVENT, club: CLUB })).toBe(DISPUTE_ENDS_EVENT);
		expect(text({ club: CLUB })).toBe(DISPUTE_ENDS);
		expect(text({})).toBe(DISPUTE_ENDS);
	});

	// The holds list gives a hold only to a viewer who may vouch: a player in a match with no
	// Event, or an organizer member who played in no match of it. So the vouch text depends on the
	// viewer only, and there is no text for a player in an Event match.
	it('picks the vouch text by the viewer only', () => {
		const vouch = (match: ReturnType<typeof sampleMatch>) =>
			statusInfo(match, { vouched: false })?.terms.find((t) => t.term === 'Vouch')?.text;
		expect(vouch(viewerMatch({}, { status: 'confirmed' }))).toBe(VOUCH_MEANS);
		expect(vouch(viewerMatch({}, { status: 'confirmed', event: EVENT }))).toBe(VOUCH_MEANS);
		expect(vouch(sampleMatch({ status: 'confirmed', event: EVENT }))).toBe(VOUCH_MEANS_ORGANIZER);
		expect(vouch(sampleMatch({ status: 'confirmed' }))).toBe(VOUCH_MEANS_ORGANIZER);
	});

	it('has no vouch text for a player in an Event match, since none is ever shown', () => {
		expect(Object.keys(statusModule)).not.toContain('VOUCH_MEANS_EVENT');
	});

	it('explains on hold, and vouch only while the side has not vouched', () => {
		const match = viewerMatch({}, { status: 'confirmed' });
		expect(statusInfo(match, { vouched: false })?.label).toBe('What do on hold and vouch mean?');
		expect(statusInfo(match, { vouched: true })?.label).toBe('What does on hold mean?');
		expect(statusInfo(match, { vouched: true })?.terms[0].text).toContain(HOLD_ENDS);
	});

	it('names every term on a disputed match on hold', () => {
		const info = statusInfo(viewerMatch({}, { status: 'disputed' }), { vouched: false });
		expect(info?.label).toBe('What do disputed, on hold and vouch mean?');
	});

	it('has nothing to explain on a pending, confirmed or voided match that is not held', () => {
		for (const status of ['pending', 'confirmed', 'voided'] as const) {
			expect(statusInfo(viewerMatch({}, { status }))).toBeNull();
		}
		expect(statusInfo(viewerMatch({}, { status: 'voided' }), { vouched: false })).toBeNull();
	});

	it('keeps each term to a few short sentences, in plain words', () => {
		const match = viewerMatch({}, { status: 'disputed' });
		for (const info of [
			statusInfo(match, { vouched: false }),
			statusInfo({ ...match, event: EVENT }, { vouched: false }),
			statusInfo({ ...match, club: CLUB }, { vouched: false }),
			statusInfo(sampleMatch({ status: 'confirmed' }), { vouched: false })
		]) {
			for (const { text } of info!.terms) {
				expect(text).not.toContain('—');
				expect(text).not.toMatch(/moderator|OPEN rating/i);
				expect(text.match(/[.?!](\s|$)/g)!.length).toBeLessThanOrEqual(3);
			}
		}
	});

	it('keeps the correction page reasons to two sentences at most, in plain words', () => {
		// When the status panel offers Dispute, the correction page shows the Club-only reason and
		// the dispute advice together, so they are checked together too.
		for (const text of [
			CORRECT_EVENT_NOTE,
			CORRECT_CLUB_NOTE,
			`${CORRECT_CLUB_NOTE} ${CORRECT_CLUB_DISPUTE}`,
			`${CORRECT_APP_NOTE} ${CORRECT_CLUB_DISPUTE}`
		]) {
			expect(text).not.toContain('—');
			expect(text).not.toMatch(/moderator|OPEN rating/i);
			expect(text.match(/[.?!](\s|$)/g)!.length).toBeLessThanOrEqual(2);
		}
	});
});

/** The matches the dispute wording depends on: an event, a correction the app could offer, or neither. */
const DISPUTED_FROM = {
	event: { event: EVENT, club: CLUB },
	correctable: {},
	club: { club: CLUB },
	app: { sentByApp: { name: 'Marigold Match Desk' } },
	private: { teamB: team('b', privatePlayer, kit) }
} as const;

describe('canDisputeConfirmed', () => {
	it('is true on a confirmed match the player is in and has not disputed', () => {
		for (const decision of ['none', 'confirm'] as const) {
			for (const overrides of Object.values(DISPUTED_FROM)) {
				const match = viewerMatch({ decision }, { status: 'confirmed', ...overrides });
				expect(canDisputeConfirmed(match)).toBe(true);
			}
		}
	});

	it('is false once the player disputed or withdrew, since a player disputes a match once', () => {
		for (const decision of ['dispute', 'withdraw'] as const) {
			expect(canDisputeConfirmed(viewerMatch({ decision }, { status: 'confirmed' }))).toBe(false);
		}
	});

	it('is false on any other status, and for someone who did not play', () => {
		for (const status of ['pending', 'disputed', 'voided'] as const) {
			expect(canDisputeConfirmed(viewerMatch({}, { status }))).toBe(false);
		}
		expect(canDisputeConfirmed(sampleMatch({ status: 'confirmed' }))).toBe(false);
	});
});

describe('the dispute wording', () => {
	const confirmed = (kind: keyof typeof DISPUTED_FROM) =>
		viewerMatch({}, { status: 'confirmed', ...DISPUTED_FROM[kind] });
	const pending = (kind: keyof typeof DISPUTED_FROM) => viewerMatch({}, DISPUTED_FROM[kind]);
	const KINDS = ['event', 'correctable', 'club', 'app', 'private'] as const;

	it("names the event's organizer only on an event match, and only for some matches", () => {
		for (const kind of KINDS) {
			for (const text of [
				disputeSectionText(confirmed(kind)),
				disputeCopy(confirmed(kind)).description,
				disputeCopy(pending(kind)).description
			]) {
				if (kind === 'event') {
					expect(text).toMatch(/For some event matches, the event's organizer can settle/);
				} else {
					expect(text).not.toMatch(/organizer/i);
				}
			}
		}
	});

	it('mentions correcting a confirmed match only where the app could offer it, as a possibility', () => {
		for (const kind of KINDS) {
			for (const text of [
				disputeSectionText(confirmed(kind)),
				disputeCopy(confirmed(kind)).description
			]) {
				if (kind === 'correctable') expect(text).toMatch(/may then be able to correct the score/);
				else expect(text).not.toMatch(/correct/i);
			}
		}
	});

	it('says to correct a pending match instead when only the score is wrong, where it can be', () => {
		for (const kind of KINDS) {
			const { description } = disputeCopy(pending(kind));
			if (kind === 'correctable') {
				expect(description).toMatch(/If only the score is wrong, correct the score instead\./);
			} else {
				expect(description).not.toMatch(/correct/i);
			}
		}
	});

	it('always says the match is marked as disputed, does not count, and can be disputed once', () => {
		for (const kind of KINDS) {
			for (const match of [confirmed(kind), pending(kind)]) {
				const { description } = disputeCopy(match);
				expect(description).toMatch(/marks the match as disputed/);
				expect(description).toMatch(/doesn't count while it's disputed/);
				expect(description).toMatch(/You can withdraw your dispute later/);
				expect(description).toMatch(/you can only dispute a match once/);
			}
			// A held match doesn't count already, so the section never says it stops counting.
			expect(disputeSectionText(confirmed(kind))).toMatch(/doesn't count while it's disputed/);
			expect(disputeSectionText(confirmed(kind))).not.toMatch(/stops? counting/);
		}
	});

	it('disputes the match where more than the score can be wrong, otherwise the score', () => {
		for (const kind of KINDS) {
			expect(disputeCopy(confirmed(kind))).toMatchObject({
				title: 'Dispute this match?',
				action: 'Dispute match'
			});
		}
		expect(disputeCopy(pending('correctable'))).toMatchObject({
			title: 'Is this match wrong?',
			action: 'Dispute match'
		});
		for (const kind of ['event', 'club', 'app', 'private'] as const) {
			expect(disputeCopy(pending(kind))).toMatchObject({
				title: 'Dispute this score?',
				action: 'Dispute score'
			});
		}
	});

	it('names the button by when to use it on a pending match the player can correct', () => {
		expect(disputeLabel(pending('correctable'))).toBe("Didn't happen or wrong players");
		for (const kind of ['event', 'club', 'app', 'private'] as const) {
			expect(disputeLabel(pending(kind))).toBe('Dispute');
		}
		for (const kind of KINDS) expect(disputeLabel(confirmed(kind))).toBe('Dispute');
	});

	it('keeps the section to two short sentences, in plain words', () => {
		for (const kind of KINDS) {
			const section = disputeSectionText(confirmed(kind));
			expect(section.match(/[.?!](\s|$)/g)!.length).toBeLessThanOrEqual(2);
			for (const text of [section, disputeCopy(confirmed(kind)).description]) {
				expect(text).not.toContain('—');
				expect(text).not.toMatch(/moderator|OPEN rating/i);
			}
		}
	});
});

describe('a confirmed match that can be disputed', () => {
	it('still asks nothing of the player: quiet, plain, and with no actions', () => {
		const match = viewerMatch({ a: true, b: true }, { status: 'confirmed' });
		expect(canDisputeConfirmed(match)).toBe(true);
		expect(panelIsQuiet(match)).toBe(true);
		expect(panelTone(match)).toBe('plain');
		expect(hasActions(match)).toBe(false);
	});
});
