import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RATING_TERMS, nextStepText, ratingTerms } from './ratings.js';
import { ratingWithPath } from './reliability-path-testing.js';
import type { InfoTerm } from '#lib/ui/info-popover/index.js';
import type { Rating } from './types.js';

// Reliability copy never says how sure a rating is in words that promise more than the level
// means (frontend#576, app/AGENTS.md). This check fails on any of them, case ignored, in the
// ratings popover's terms and in every app file that mentions reliability.

/** The words that may not appear: "accurate", "accuracy", and any word starting with "trust" or "confiden". */
const BANNED = /accurate|accuracy|\btrust\w*|\bconfiden\w*/gi;

/** Each banned word in `text`, as written. */
function bannedWords(text: string): string[] {
	return [...text.matchAll(BANNED)].map((match) => match[0]);
}

/** The app's src folder. This file is src/lib/features/players/reliability-copy.test.ts. */
const SRC = decodeURIComponent(new URL('../../../', import.meta.url).pathname);
const LEFT_OUT = ['lib/api/generated/', 'lib/api/schema/', 'lib/mocks/'];

function sourceFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return sourceFiles(path);
		return /\.(ts|svelte)$/.test(entry.name) && !/\.test\.|\.spec\./.test(entry.name) ? [path] : [];
	});
}

describe('bannedWords', () => {
	it('finds each banned word, case ignored', () => {
		expect(bannedWords('An accurate rating.')).toEqual(['accurate']);
		expect(bannedWords('Its Accuracy grows.')).toEqual(['Accuracy']);
		expect(bannedWords('Trust it. Trusted players. trustworthy.')).toEqual([
			'Trust',
			'Trusted',
			'trustworthy'
		]);
		expect(bannedWords('Confidence is high. Confident.')).toEqual(['Confidence', 'Confident']);
	});

	it('passes plain reliability copy', () => {
		expect(bannedWords('How settled a rating is. Reliable: settled.')).toEqual([]);
	});
});

describe('reliability copy', () => {
	it('has no banned word in the ratings popover terms', () => {
		const rating: Rating = {
			format: 'doubles',
			value: 3.51,
			reliability: 80,
			reliabilityLevel: 'reliable',
			established: true,
			demonstration: true,
			updatedAt: '2026-11-15T09:00:00Z',
			matchesPlayed: 31,
			lastPlayed: '2026-11-03',
			percentile: null
		};
		const terms: InfoTerm[] = [...Object.values(RATING_TERMS), ...ratingTerms([rating], '1.0.0')];
		for (const item of terms) {
			const words = [item.term, item.text, item.link?.text ?? ''].flatMap(bannedWords);
			expect(words, item.term).toEqual([]);
		}
	});

	it('has no banned word in the next step, in any state', () => {
		const counts = [null, 1, 8];
		const types = ['tournament', 'league', 'rec_verified', 'self_reported'] as const;
		let said = 0;
		for (const format of ['doubles', 'singles'] as const)
			for (const newContacts of counts)
				for (const sameContacts of counts)
					for (const verifiedNeeded of [0, 1, 3])
						for (const type of types) {
							const assumedMatch = { type, bestOf: 3, gameTarget: 11 };
							const path = { newContacts, sameContacts, verifiedNeeded, assumedMatch };
							const text = nextStepText(ratingWithPath(path, { format }));
							if (text === null) continue;
							said += 1;
							expect(bannedWords(text), text).toEqual([]);
						}
		// Every state but the two formats' "no count and no verified match" has a text.
		expect(said).toBe(2 * 4 * (3 * 3 * 3 - 1));
	});

	it('has no banned word in any app file that mentions reliability', () => {
		const found: string[] = [];
		for (const path of sourceFiles(SRC)) {
			const file = relative(SRC, path);
			if (LEFT_OUT.some((dir) => file.startsWith(dir))) continue;
			const text = readFileSync(path, 'utf8');
			if (!/reliab/i.test(text)) continue;
			for (const word of bannedWords(text)) found.push(`${file}: ${word}`);
		}
		expect(found).toEqual([]);
	});
});
