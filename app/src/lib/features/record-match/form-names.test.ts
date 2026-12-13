// Frontend#570: a player entered by OPEN code shows by name once the backend gives one.
import { describe, expect, it } from 'vitest';
import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import type { SearchFailure, SearchResult } from '#lib/features/find-players/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { blankOrganizerDraft, type Draft } from './draft.js';
import { RecordForm } from './form.svelte.js';

function code(key: string): PlayerCode {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === key)!.code);
	if (!parsed.ok) throw new Error('bad fixture code');
	return parsed.value;
}

const tamsin = code('tamsin');
const oren = code('oren');
const kit = code('kit');
const bea = code('bea');
const rosa = code('rosa');

const nobody: SearchResult = { ok: true, items: [] };
const failed = (kind: SearchFailure = 'offline'): SearchResult => ({
	ok: false,
	kind,
	retryAfter: null
});

/** A lookup that answers when the test says so, and the codes it was asked for. */
function setup(own: PlayerCode | null = tamsin) {
	const asked: PlayerCode[] = [];
	const waiting: { code: PlayerCode; resolve: (result: SearchResult) => void }[] = [];
	const lookup = (wanted: PlayerCode) => {
		asked.push(wanted);
		return new Promise<SearchResult>((resolve) => waiting.push({ code: wanted, resolve }));
	};
	const organizer = own
		? null
		: { asksReason: false, dates: { min: '2026-01-01', max: '2026-01-02', message: 'No.' } };
	const form = new RecordForm(own, { lookup, organizer });
	/** Answer the oldest open lookup of this code, and let the form take it. */
	const answer = async (wanted: PlayerCode, result: SearchResult | string) => {
		const index = waiting.findIndex((one) => one.code === wanted);
		if (index < 0) throw new Error(`${wanted} was not asked for`);
		const [open] = waiting.splice(index, 1);
		open.resolve(
			typeof result === 'string' ? { ok: true, items: [{ code: wanted, name: result }] } : result
		);
		await new Promise((r) => setTimeout(r));
	};
	const type = (slot: RecordForm['partner'], text: string) => {
		slot.text = text;
		return form.commit(slot);
	};
	return { form, asked, answer, type };
}

const draftWith = (slots: Partial<Draft>): Draft => {
	const { first, ...blank } = blankOrganizerDraft('2026-01-02');
	expect(first.code).toBeNull();
	return { ...blank, ...slots };
};

describe('RecordForm names a typed code', () => {
	it('shows the code at once, then the name, and keeps the name in the draft', async () => {
		const { form, asked, answer, type } = setup();
		expect(type(form.partner, oren.toLowerCase().replaceAll('-', ''))).toBe(true);
		expect(form.partner).toMatchObject({ code: oren, name: '' });
		expect(asked).toEqual([oren]);
		await answer(oren, 'Oren Quill');
		expect(form.partner).toMatchObject({ code: oren, name: 'Oren Quill', notFound: false });
		expect(form.draft.partner).toEqual({ code: oren, name: 'Oren Quill' });
	});

	it('looks up each slot, the first one of an organizer too', async () => {
		const { form, asked, answer, type } = setup(null);
		type(form.first, tamsin);
		type(form.partner, oren);
		type(form.opponents[0], kit);
		type(form.opponents[1], bea);
		expect(asked).toEqual([tamsin, oren, kit, bea]);
		await answer(bea, 'Bea Marlowe');
		await answer(tamsin, 'Tamsin Vale');
		expect(form.opponents[1].name).toBe('Bea Marlowe');
		expect(form.first.name).toBe('Tamsin Vale');
		expect(form.partner.name).toBe('');
		expect(form.opponents[0].name).toBe('');
	});

	it('does not look up a player picked by name, or text that is no code', () => {
		const { form, asked, type } = setup();
		form.choose(form.partner, { code: oren, name: 'Oren Quill' });
		expect(form.partner.name).toBe('Oren Quill');
		expect(type(form.opponents[0], 'P-AAAA')).toBe(false);
		expect(type(form.opponents[0], oren)).toBe(false);
		expect(asked).toEqual([]);
		// The same slots do ask for a code that checks out.
		type(form.opponents[0], kit);
		expect(asked).toEqual([kit]);
	});
});

describe('RecordForm with a code no active player has', () => {
	it('marks the slot, keeps the code, and adds no error', async () => {
		const { form, answer, type } = setup();
		type(form.partner, oren);
		await answer(oren, nobody);
		expect(form.partner).toMatchObject({ code: oren, name: '', notFound: true, error: '' });
		expect(form.errors).toEqual({});
		expect(form.summary).toEqual([]);
		// The mark is not kept: only the code and the (empty) name are.
		expect(form.draft.partner).toEqual({ code: oren, name: '' });
	});

	it('drops the mark when the slot is cleared, filled again or restored', async () => {
		const { form, answer, type } = setup();
		type(form.partner, oren);
		await answer(oren, nobody);
		expect(form.partner.notFound).toBe(true);
		form.remove(form.partner);
		expect(form.partner.notFound).toBe(false);

		type(form.partner, oren);
		expect(form.partner.notFound).toBe(true);
		form.restore(draftWith({ partner: { code: kit, name: 'Kit Ashdown' } }));
		expect(form.partner).toMatchObject({ code: kit, name: 'Kit Ashdown', notFound: false });
	});
});

describe('RecordForm when a lookup fails', () => {
	for (const kind of ['offline', 'throttled', 'signed-out', 'other'] as const) {
		it(`leaves the code alone (${kind}), and asks again only when told to`, async () => {
			const { form, asked, answer, type } = setup();
			type(form.partner, oren);
			await answer(oren, failed(kind));
			expect(form.partner).toMatchObject({ code: oren, name: '', notFound: false, error: '' });
			expect(form.errors).toEqual({});
			expect(asked).toEqual([oren]);
			form.lookUpNames();
			expect(asked).toEqual([oren, oren]);
			await answer(oren, 'Oren Quill');
			expect(form.partner.name).toBe('Oren Quill');
		});
	}

	it('asks only for the slots still without an answer', async () => {
		const { form, asked, answer, type } = setup();
		type(form.partner, oren);
		type(form.opponents[0], kit);
		type(form.opponents[1], bea);
		await answer(oren, 'Oren Quill');
		await answer(kit, nobody);
		await answer(bea, failed());
		form.lookUpNames();
		expect(asked).toEqual([oren, kit, bea, bea]);
	});

	it('asks once more when the connection came back before an open lookup failed', async () => {
		const { form, asked, answer, type } = setup();
		type(form.partner, oren);
		form.lookUpNames();
		expect(asked).toEqual([oren]);
		await answer(oren, failed());
		expect(asked).toEqual([oren, oren]);
		await answer(oren, failed());
		expect(asked).toEqual([oren, oren]);
	});
});

describe('RecordForm with a late name', () => {
	it('changes nothing when the slot was cleared', async () => {
		const { form, answer, type } = setup();
		type(form.partner, oren);
		form.remove(form.partner);
		await answer(oren, 'Oren Quill');
		expect(form.partner).toMatchObject({ code: null, name: '', notFound: false });
	});

	it('changes nothing when the slot has another code', async () => {
		const { form, answer, type } = setup();
		type(form.partner, oren);
		form.remove(form.partner);
		type(form.partner, kit);
		await answer(oren, nobody);
		expect(form.partner).toMatchObject({ code: kit, name: '', notFound: false });
		await answer(kit, 'Kit Ashdown');
		expect(form.partner.name).toBe('Kit Ashdown');
	});

	it('follows a code that moved to another slot', async () => {
		const { form, asked, answer, type } = setup();
		type(form.partner, oren);
		form.remove(form.partner);
		type(form.opponents[1], oren);
		expect(asked).toEqual([oren]);
		await answer(oren, 'Oren Quill');
		expect(form.opponents[1].name).toBe('Oren Quill');
		expect(form.partner.name).toBe('');
	});

	it('does not replace the name of a player picked meanwhile', async () => {
		const { form, answer, type } = setup();
		type(form.partner, oren);
		form.remove(form.partner);
		form.choose(form.partner, { code: oren, name: 'Oren Quill' });
		await answer(oren, nobody);
		expect(form.partner).toMatchObject({ name: 'Oren Quill', notFound: false });
	});

	it('still names a slot the format hides', async () => {
		const { form, answer, type } = setup();
		type(form.partner, oren);
		form.format = 'singles';
		await answer(oren, 'Oren Quill');
		form.format = 'doubles';
		expect(form.partner.name).toBe('Oren Quill');
	});

	it('changes nothing, and asks nothing, once the lookups are stopped', async () => {
		const { form, asked, answer, type } = setup();
		type(form.partner, oren);
		type(form.opponents[0], kit);
		form.stopLookups();
		await answer(oren, 'Oren Quill');
		await answer(kit, nobody);
		expect(form.partner.name).toBe('');
		expect(form.opponents[0].notFound).toBe(false);
		form.lookUpNames();
		type(form.opponents[1], bea);
		expect(form.opponents[1].code).toBe(bea);
		expect(asked).toEqual([oren, kit]);
	});
});

describe('RecordForm asks once', () => {
	it('gives a code entered again the answer it already has', async () => {
		const { form, asked, answer, type } = setup();
		type(form.partner, oren);
		await answer(oren, 'Oren Quill');
		form.remove(form.partner);
		type(form.opponents[0], oren);
		expect(form.opponents[0].name).toBe('Oren Quill');

		type(form.partner, kit);
		await answer(kit, nobody);
		form.remove(form.partner);
		type(form.partner, kit);
		expect(form.partner.notFound).toBe(true);
		expect(asked).toEqual([oren, kit]);
	});
});

describe('RecordForm opened with codes', () => {
	it('looks up each restored code that has no name, and only those', async () => {
		const { form, asked, answer } = setup();
		form.restore(
			draftWith({
				partner: { code: oren, name: '' },
				opponents: [
					{ code: kit, name: 'Kit Ashdown' },
					{ code: rosa, name: '' }
				]
			})
		);
		expect(asked).toEqual([]);
		form.lookUpNames();
		expect(asked).toEqual([oren, rosa]);
		await answer(oren, 'Oren Quill');
		await answer(rosa, nobody);
		expect(form.partner.name).toBe('Oren Quill');
		expect(form.opponents[0].name).toBe('Kit Ashdown');
		expect(form.opponents[1].notFound).toBe(true);
	});
});

describe('RecordForm sends without waiting', () => {
	it('sends a code whose name has not come yet', async () => {
		const { form, answer, type } = setup();
		type(form.partner, oren);
		type(form.opponents[0], kit);
		// Left in the box: sending turns it into a chip, and looks it up.
		form.opponents[1].text = bea;
		form.games[0] = { a: '11', b: '7' };
		await answer(kit, nobody);
		let sent: readonly string[] = [];
		const result = await form.send(async (input) => {
			sent = [...input.teamA, ...input.teamB];
			throw new TypeError('stop here');
		});
		expect(result).toBeNull();
		expect(sent).toEqual([tamsin, oren, kit, bea]);
		await answer(bea, 'Bea Marlowe');
		expect(form.opponents[1].name).toBe('Bea Marlowe');
	});
});
