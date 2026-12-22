import { describe, expect, it } from 'vitest';
import { SHARE_URL, ageOn, canShareCard, cardFileName, cardSpec, shareText } from './share-card.js';
import { ratingCard } from './share-card.js';
import type { Rating } from './types.js';

const on = (iso: string) => new Date(`${iso}T12:00:00Z`);

describe('ageOn', () => {
	it('counts the birth from the last day of the birth month', () => {
		// Born in April 2000: 18 only once April 30 2018 has come.
		expect(ageOn(2000, 4, on('2018-04-29'))).toBe(17);
		expect(ageOn(2000, 4, on('2018-04-30'))).toBe(18);
		// A leap-year February ends on the 29th, counted by the birth year, as the backend does.
		expect(ageOn(2000, 2, on('2018-02-28'))).toBe(17);
		expect(ageOn(2000, 2, on('2018-03-01'))).toBe(18);
		expect(ageOn(2001, 2, on('2019-02-27'))).toBe(17);
		expect(ageOn(2001, 2, on('2019-02-28'))).toBe(18);
	});
});

describe('canShareCard', () => {
	const now = new Date('2026-12-20T10:00:00Z');

	it('is on for an adult', () => {
		expect(canShareCard(1988, 4, now)).toBe(true);
	});

	it('is off before 18, up to the last day of the birth month', () => {
		expect(canShareCard(2008, 12, new Date('2026-12-30T23:00:00Z'))).toBe(false);
		// 18 on December 31 2026 at UTC-12, which is 12:00 UTC on January 1 2027 and later.
		expect(canShareCard(2008, 12, new Date('2026-12-31T11:59:00Z'))).toBe(false);
		expect(canShareCard(2008, 12, new Date('2026-12-31T12:00:00Z'))).toBe(true);
		expect(canShareCard(2012, 1, now)).toBe(false);
	});

	it('is off when the birth is not known or is not a month', () => {
		expect(canShareCard(null, 4, now)).toBe(false);
		expect(canShareCard(1988, undefined, now)).toBe(false);
		expect(canShareCard(1988, 0, now)).toBe(false);
		expect(canShareCard(1988, 13, now)).toBe(false);
		expect(canShareCard(1988.5, 4, now)).toBe(false);
	});
});

describe('cardSpec', () => {
	const base = { format: 'doubles', value: 3.4, level: 'building', name: null } as const;

	it('shows the format, two decimals, the level and the Demonstration label', () => {
		const spec = cardSpec(base);
		expect(spec).toMatchObject({
			format: 'Doubles',
			rating: '3.40',
			level: 'building',
			levelLabel: 'Building',
			pill: 'Demonstration rating',
			host: 'openpb.org',
			name: null
		});
		expect(spec.description).toBe(
			'Doubles rating 3.40. Reliability: Building. Demonstration rating. openpb.org'
		);
	});

	it('has the name only when one is given', () => {
		expect(cardSpec({ ...base, name: 'Riley Marsh' }).name).toBe('Riley Marsh');
		expect(cardSpec({ ...base, name: 'Riley Marsh' }).description).toMatch(/^Riley Marsh\. /);
		expect(cardSpec({ ...base, name: '  ' }).name).toBeNull();
	});

	it('says each level the backend sent', () => {
		expect(cardSpec({ ...base, level: 'new' }).levelLabel).toBe('New');
		expect(cardSpec({ ...base, level: 'reliable' }).levelLabel).toBe('Reliable');
	});

	it('never calls it an OPEN rating or holds a code or a link beyond the host', () => {
		const spec = cardSpec({ ...base, name: 'Riley Marsh' });
		const all = JSON.stringify(spec) + shareText('doubles') + cardFileName('doubles');
		expect(all).not.toMatch(/OPEN rating/i);
		expect(all).not.toMatch(/[A-Z0-9]{3}-[A-Z0-9]{4}/);
		expect(SHARE_URL).toBe('https://openpb.org');
		expect(SHARE_URL).not.toMatch(/\?|#|\/.+/.source.replace('.+', '[^/]'));
	});
});

describe('cardFileName', () => {
	it('names the format and nothing else', () => {
		expect(cardFileName('doubles')).toBe('open-doubles-rating.png');
		expect(cardFileName('mixed_doubles')).toBe('open-mixed-doubles-rating.png');
	});
});

describe('ratingCard', () => {
	const rating: Rating = {
		format: 'singles',
		value: 3.4,
		reliability: 40,
		reliabilityLevel: 'building',
		established: false,
		demonstration: true,
		updatedAt: '2026-11-15T09:00:00Z',
		matchesPlayed: 12,
		lastPlayed: '2026-11-02',
		percentile: null
	};

	it("has the rating's own title, file, words and picture", () => {
		const card = ratingCard(rating);
		expect(card.title).toBe('Share your Singles rating');
		expect(card.fileName).toBe('open-singles-rating.png');
		expect(card.text).toBe('My Singles rating on OPEN. It is a demonstration rating.');
		for (const name of [null, 'Riley Marsh']) {
			expect(card.spec(name)).toEqual(
				cardSpec({ format: 'singles', value: 3.4, level: 'building', name })
			);
		}
	});
});
