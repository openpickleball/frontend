import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { ALPHABET, CODE_TYPES, buildCode, normalizeCode, type CodeTypeName } from './codes';

const typeName = fc.constantFrom<CodeTypeName>('player', 'match');
const alphabetChar = fc.constantFrom(...ALPHABET);

/** A made-up valid code of a random type, in canonical form. */
const validCode = typeName.chain((type) =>
	fc
		.string({
			unit: alphabetChar,
			minLength: CODE_TYPES[type].length - 1,
			maxLength: CODE_TYPES[type].length - 1
		})
		.map((random) => ({ type, code: buildCode(type, random) }))
);

/** Up to three spaces or hyphens, as people type them. */
const separators = fc
	.array(fc.constantFrom(' ', '-'), { maxLength: 3 })
	.map((chars) => chars.join(''));

describe('normalizeCode', () => {
	it('never throws for any value', async () => {
		await fc.assert(
			fc.property(fc.anything(), typeName, (raw, type) => {
				normalizeCode(raw, type);
			})
		);
	});

	it('never throws for any text', async () => {
		await fc.assert(
			fc.property(fc.string({ unit: 'binary' }), typeName, (raw, type) => {
				normalizeCode(raw, type);
			})
		);
	});

	it('gives a code that normalizes to itself', async () => {
		const typed = fc.oneof(
			fc.string({ unit: 'binary' }),
			fc.string({ unit: fc.constantFrom(...ALPHABET, ...'ilopm -'), maxLength: 20 })
		);
		await fc.assert(
			fc.property(typed, typeName, (raw, type) => {
				const first = normalizeCode(raw, type);
				if (!first.ok) return;
				expect(normalizeCode(first.value, type)).toEqual(first);
			})
		);
	});

	it('gives a built code back in any case and with any spaces or hyphens', async () => {
		const typed = validCode.chain(({ type, code }) => {
			const chars = [...code.replaceAll('-', '')];
			return fc
				.tuple(
					fc.array(fc.boolean(), { minLength: chars.length, maxLength: chars.length }),
					fc.array(separators, { minLength: chars.length + 1, maxLength: chars.length + 1 })
				)
				.map(([lower, gaps]) => ({
					type,
					code,
					raw:
						chars.map((c, i) => gaps[i] + (lower[i] ? c.toLowerCase() : c)).join('') +
						gaps[chars.length]
				}));
		});
		await fc.assert(
			fc.property(typed, ({ type, code, raw }) => {
				expect(normalizeCode(raw, type)).toEqual({ ok: true, value: code });
			})
		);
	});

	it('fails the check when one character changes to another alphabet character', async () => {
		const changed = validCode.chain(({ type, code }) => {
			const body = code.slice(1).replaceAll('-', '');
			return fc
				.tuple(fc.nat({ max: body.length - 1 }), fc.nat({ max: ALPHABET.length - 2 }))
				.map(([position, offset]) => {
					// Skip the current character, so the new one always differs.
					const current = ALPHABET.indexOf(body[position]);
					const next = ALPHABET[(current + 1 + offset) % ALPHABET.length];
					const raw =
						CODE_TYPES[type].prefix + body.slice(0, position) + next + body.slice(position + 1);
					return { type, raw };
				});
		});
		await fc.assert(
			fc.property(changed, ({ type, raw }) => {
				const result = normalizeCode(raw, type);
				expect(result.ok).toBe(false);
				if (!result.ok) expect(result.error.reason).toBe('bad_check');
			})
		);
	});
});
