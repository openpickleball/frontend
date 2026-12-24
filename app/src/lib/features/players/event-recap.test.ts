import { describe, expect, it } from 'vitest';
import { NO_EVENT_RECAP, eventTiles, eventUnlock } from './event-recap.js';
import { eventOf, sparseEventOf } from './season-recap-testing.js';

// Made-up counts and names.
const NAME = 'Larkspur Winter League';

const cards = (event: string | null = null) =>
	eventTiles(eventOf()).map(({ card }) => ({
		title: card!.title,
		file: card!.fileName,
		text: card!.text,
		picture: card!.spec(null, event).description
	}));

describe('the cards of an event', () => {
	it('say "one event", with no name anywhere', () => {
		expect(cards()).toEqual([
			{
				title: 'Share your matches played',
				file: 'open-event-matches-played.png',
				text: 'I played 6 matches on OPEN at one event.',
				picture: 'One event. 6 matches played. openpb.org'
			},
			{
				title: 'Share your days played',
				file: 'open-event-days-played.png',
				text: 'My matches on OPEN at one event were on 2 days.',
				picture: 'One event. 2 days played. openpb.org'
			},
			{
				title: 'Share your best run',
				file: 'open-event-best-run.png',
				text: 'My best run on OPEN at one event is 3 wins in a row.',
				picture: 'Best run · One event. 3 wins in a row. openpb.org'
			},
			{
				title: 'Share your close games',
				file: 'open-event-close-games.png',
				text: 'I won 3 of 5 close games on OPEN at one event.',
				picture: 'One event. 3 of 5 close games won. openpb.org'
			},
			{
				title: 'Share your partner matches',
				file: 'open-event-partner-matches.png',
				text: 'I played 5 of my 6 doubles matches on OPEN at one event with my most frequent partner.',
				picture: 'One event. 5 of 6 doubles matches with your most frequent partner. openpb.org'
			}
		]);
		expect(JSON.stringify(cards())).not.toMatch(/Larkspur|so far/);
	});

	it("have the event's name on the picture only, once it is asked for", () => {
		const [off, on] = [cards(), cards(NAME)];
		expect(on.map(({ picture }) => picture)).toEqual(
			off.map(({ picture }) => picture.replace('One event', NAME))
		);
		expect(on[2].picture).toBe(`Best run · ${NAME}. 3 wins in a row. openpb.org`);
		expect(JSON.stringify(on.map(({ title, file, text }) => [title, file, text]))).not.toContain(
			'Larkspur'
		);
	});

	it("carry the event's name for the switch, and none when it is blank", () => {
		for (const { card } of eventTiles(eventOf())) expect(card!.event).toBe(NAME);
		const blank = eventOf({ event: { code: 'E-AAAA-AAAA', name: ' ' } });
		for (const { card } of eventTiles(blank)) {
			expect(card!.event).toBeUndefined();
			expect(card!.spec(null, ' ').description).toMatch(/One event/);
		}
	});
});

describe('with too little to show', () => {
	it('says how many matches a recap needs, and not to play more', () => {
		expect(eventUnlock(sparseEventOf())).toEqual({
			text: 'OPEN has 1 match for your recap of this event.',
			unlock: 'A recap needs 2 matches.'
		});
	});

	it('never says that the event does not exist', () => {
		expect(NO_EVENT_RECAP).toEqual({
			text: "There's no recap for this event.",
			unlock:
				'A recap counts your matches in the event. Pending, disputed, voided and on hold matches are left out.'
		});
	});
});
