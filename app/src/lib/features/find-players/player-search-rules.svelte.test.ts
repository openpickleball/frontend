/**
 * How the player search reads text that may be an OPEN code or a name: look-alike letters, a
 * missing prefix or hyphens, a wrong check character, and names that resemble codes. Each block
 * starts with the review finding it covers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALPHABET, buildCode, parsePlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode } from './search.js';
import { PARTIAL, setup } from './testing/player-search.js';

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

// Found in the live drive: a code of the right length with a wrong check character (a typo)
// was told to "enter the whole OPEN code", which it already is.
const BEA = PLAYERS.find((p) => p.key === 'bea')!.code;
/** Bea's code with its check character changed, as a typo would. */
const TYPO = BEA.slice(0, -1) + ALPHABET[(ALPHABET.indexOf(BEA.slice(-1)) + 1) % ALPHABET.length];

describe('PlayerSearch with a mistyped whole code', () => {
	it('says the code does not look right, not to enter the whole code, and sends nothing', async () => {
		const { finder, lookup, search } = setup();
		expect(looksLikeCode(TYPO)).toBe(true);
		finder.query(TYPO);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
		expect(finder.status).toBe('hint');
		expect(finder.message).toBe('That OPEN code does not look right. Check each character.');
		expect(lookup).not.toHaveBeenCalled();
		expect(search).not.toHaveBeenCalled();
	});
});

// Review finding: a code typed with "P-" and look-alike letters but no digit, such as
// "P-ABCD-EFLS" (L for 1), was searched as a name, and part of one, such as "P-JKL", was sent as
// a name search. "P-" with no space is a code's shape even without a digit. "P Smith" is a name.
/** A made-up code with a 1 and no other digit, and the same code typed with L for the 1. */
function lettersOnlyCode(): { code: string; typed: string } {
	for (const random of ['ABCDEF1', 'ABCDEG1', 'ABCDEH1', 'ABCDEJ1', 'ABCDEK1', 'ABCDEM1']) {
		const code = buildCode('player', random);
		if (!/\d/.test(code.slice(-1))) return { code, typed: code.replace('1', 'L') };
	}
	throw new Error('no letters-only code');
}

describe('PlayerSearch with "P-" and look-alike letters, no digit', () => {
	it('looks up the whole code', async () => {
		const { code, typed } = lettersOnlyCode();
		expect(/\d/.test(typed)).toBe(false);
		expect(parsePlayerCode(typed).ok).toBe(true);
		const { finder, lookup, search } = setup();
		finder.query(typed);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(search).not.toHaveBeenCalled();
		expect(lookup).toHaveBeenCalledTimes(1);
		expect(lookup.mock.calls[0][0]).toBe(code);
	});

	it('gives the domain message for a whole one that fails the check', async () => {
		const { typed } = lettersOnlyCode();
		const wrong = typed.slice(0, -1) + (typed.endsWith('Z') ? 'Y' : 'Z');
		expect(parsePlayerCode(wrong).ok).toBe(false);
		const { finder, lookup, search } = setup();
		finder.query(wrong);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
		expect(finder.status).toBe('hint');
		expect(finder.message).toBe('That OPEN code does not look right. Check each character.');
		expect(search).not.toHaveBeenCalled();
		expect(lookup).not.toHaveBeenCalled();
	});

	it('gives the partial hint for part of one, and sends nothing', async () => {
		const { finder, lookup, search } = setup();
		finder.query('P-JKL');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
		expect(finder.status).toBe('hint');
		expect(finder.message).toBe(PARTIAL);
		expect(search).not.toHaveBeenCalled();
		expect(lookup).not.toHaveBeenCalled();
	});

	it('still searches "P Smith" as a name', async () => {
		const { finder, lookup, search } = setup();
		finder.query('P Smith');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(search).toHaveBeenCalledTimes(1);
		expect(search.mock.calls[0][0]).toBe('P Smith');
		expect(lookup).not.toHaveBeenCalled();
	});
});

// Review finding: after the look-alike fix, a name with a digit and 8 or 9 letters and digits,
// such as "Bill 2024", read as a code once I and L became 1, so it got a code message and was
// never searched. Text that is a code only through the look-alike letters is looked up when the
// domain accepts it, and is otherwise a name.
describe('PlayerSearch with a name that has a digit', () => {
	for (const name of ['Bill 2024', 'Kelli 2nd', 'Lola 12345']) {
		it(`searches "${name}" as a name`, async () => {
			expect(looksLikeCode(name)).toBe(false);
			expect(parsePlayerCode(name).ok).toBe(false);
			const { finder, lookup, search } = setup();
			finder.query(name);
			expect(finder.status).not.toBe('hint');
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
			expect(search).toHaveBeenCalledTimes(1);
			expect(search.mock.calls[0][0]).toBe(name);
			expect(lookup).not.toHaveBeenCalled();
			expect(finder.status).toBe('empty');
		});
	}
});

// Review finding: a code typed without hyphens and one character short, such as "p7k3mqx9", is
// 8 characters starting with P, so it was read as a whole code without its prefix. When that
// fails the check, the player is still typing: it gets the partial hint, not "does not look
// right". When it passes, it is a real code in a form the backend takes, so it is looked up.
describe('PlayerSearch with a hyphenless code one character short', () => {
	const shorts = PLAYERS.map((p) => p.code.replaceAll('-', '').toLowerCase().slice(0, -1));

	it('has at least one that fails the check', () => {
		expect(shorts.some((short) => !parsePlayerCode(short).ok)).toBe(true);
	});

	for (const short of shorts) {
		it(`reads ${short} as part of a code, or as the code it is`, async () => {
			const { finder, lookup, search } = setup();
			finder.query(short);
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
			expect(search).not.toHaveBeenCalled();
			const parsed = parsePlayerCode(short);
			if (parsed.ok) {
				expect(lookup).toHaveBeenCalledTimes(1);
				expect(lookup.mock.calls[0][0]).toBe(parsed.value);
			} else {
				expect(finder.status).toBe('hint');
				expect(finder.message).toBe(PARTIAL);
				expect(lookup).not.toHaveBeenCalled();
			}
		});
	}
});

// Review finding (round 4): a one-word name of 8 or 9 letters, using code letters plus I, L or O,
// read as a code once those became digits, so it said the code did not look right and was never
// searched. The look-alike reading without "P-" needs a digit as typed.
describe('PlayerSearch with a long one-word name', () => {
	const names = [
		'Kimberly',
		'Williams',
		'Anderson',
		'Jennifer',
		'Robinson',
		'Mitchell',
		'Isabella',
		'Danielle',
		'Pemberton'
	];
	for (const name of names) {
		it(`searches "${name}" as a name`, async () => {
			const { finder, lookup, search } = setup();
			finder.query(name);
			expect(finder.status).not.toBe('hint');
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
			expect(search).toHaveBeenCalledTimes(1);
			expect(search.mock.calls[0][0]).toBe(name);
			expect(lookup).not.toHaveBeenCalled();
		});
	}
});

// Review finding: a whole code typed with O for 0 (or I or L for 1) is a code the domain accepts,
// but it was searched as a name, because `looksLikeCode` refuses those letters.
const KIT = PLAYERS.find((p) => p.key === 'kit')!.code;
describe('PlayerSearch with look-alike letters in a code', () => {
	it('has a fixture code with a 0 to test with', () => {
		expect(KIT).toContain('0');
		expect(parsePlayerCode(KIT.replace('0', 'O')).ok).toBe(true);
	});

	for (const typed of [KIT.replace('0', 'O'), KIT.replace('0', 'o').toLowerCase()]) {
		it(`looks up ${typed} as the code it stands for`, async () => {
			const { finder, lookup, search } = setup();
			finder.query(typed);
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
			expect(search).not.toHaveBeenCalled();
			expect(lookup).toHaveBeenCalledTimes(1);
			expect(lookup.mock.calls[0][0]).toBe(KIT);
		});
	}

	it('still treats a prefixed code one short as partial, with a look-alike in it', async () => {
		const { finder, lookup, search } = setup();
		finder.query(KIT.replace('0', 'O').slice(0, -1));
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
		expect(finder.status).toBe('hint');
		expect(finder.message).toBe(PARTIAL);
		expect(lookup).not.toHaveBeenCalled();
		expect(search).not.toHaveBeenCalled();
	});

	it('still searches a name with an O and a digit in it as a name', async () => {
		const { finder, lookup, search } = setup();
		finder.query('Jo3');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(lookup).not.toHaveBeenCalled();
		expect(search).toHaveBeenCalledTimes(1);
	});
});

// Review finding (round 3): the code rules still disagreed with each other. "Bert 2024" said the
// code did not look right while "Bill 2024" was searched, "Ann 7" and "Tex 2" got the partial
// hint and sent nothing, "Bill 2028" passed the check and was looked up as a code, and
// "PT6BZONQX" (O for 0) was searched as a name while "PT6BZ0NQX" got the domain's message.
const BAD_CHECK = 'That OPEN code does not look right. Check each character.';

describe('PlayerSearch reads text with a space as a name unless it starts with "P "', () => {
	for (const name of ['Bert 2024', 'Ann 7', 'Tex 2', 'Bill 2028']) {
		it(`searches "${name}" as a name`, async () => {
			const { finder, lookup, search } = setup();
			finder.query(name);
			expect(finder.status).not.toBe('hint');
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
			expect(search).toHaveBeenCalledTimes(1);
			expect(search.mock.calls[0][0]).toBe(name);
			expect(lookup).not.toHaveBeenCalled();
		});
	}
});

describe('PlayerSearch reads a whole code with O for 0 like the same code with 0', () => {
	for (const text of ['PT6BZONQX', 'PT6BZ0NQX']) {
		it(`says ${text} does not look right, and sends nothing`, async () => {
			const { finder, lookup, search } = setup();
			finder.query(text);
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
			expect(finder.status).toBe('hint');
			expect(finder.message).toBe(BAD_CHECK);
			expect(search).not.toHaveBeenCalled();
			expect(lookup).not.toHaveBeenCalled();
		});
	}
});

// Review finding: a code typed with its "P-" up to the second-last character (8 characters
// without the hyphens) was read as a whole code without its prefix. It then said the code did not
// look right, or, about 1 time in 32, looked up a different player. And a whole code with the
// wrong prefix was told to enter the whole code.
describe('PlayerSearch with a prefixed code one character short', () => {
	for (const player of PLAYERS) {
		for (const short of [player.code.slice(0, -1), player.code.slice(0, -1).replaceAll('-', ' ')]) {
			it(`asks for the whole code for ${short}, and sends nothing`, async () => {
				const { finder, lookup, search } = setup();
				finder.query(short);
				await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
				expect(finder.status).toBe('hint');
				expect(finder.message).toBe(PARTIAL);
				expect(lookup).not.toHaveBeenCalled();
				expect(search).not.toHaveBeenCalled();
			});
		}
	}
});

describe('PlayerSearch with a whole code of the wrong kind', () => {
	it('says it is not the right kind of OPEN code', async () => {
		const { finder, lookup } = setup();
		const bea = PLAYERS.find((p) => p.key === 'bea')!.code;
		finder.query(`M${bea.slice(1)}`);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
		expect(finder.status).toBe('hint');
		expect(finder.message).toBe('That is not the right kind of OPEN code.');
		expect(lookup).not.toHaveBeenCalled();
	});
});
