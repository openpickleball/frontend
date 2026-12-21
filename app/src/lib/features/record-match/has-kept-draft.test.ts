import { describe, expect, it } from 'vitest';
import { createDraftStore, draftKey, hasKeptDraft, type Draft } from './draft.js';

// Whether Simple Home says "Finish the match you started" (frontend#759). Made-up codes only.
const OWN = 'P-TEST-0001';
const TODAY = '2026-05-01';

function memory(entries: Record<string, string> = {}) {
	const items = new Map(Object.entries(entries));
	return createDraftStore(() => ({
		getItem: (key) => items.get(key) ?? null,
		setItem: (key, value) => void items.set(key, value),
		removeItem: (key) => void items.delete(key)
	}));
}

const blank: Draft = {
	format: 'doubles',
	playedOn: TODAY,
	gameTarget: 11,
	scoringType: 'side_out',
	winBy: 2,
	scoreCap: '',
	partner: { code: null, name: '' },
	opponents: [
		{ code: null, name: '' },
		{ code: null, name: '' }
	],
	games: [{ a: '', b: '' }]
};

const kept = (draft: Draft) => memory({ [draftKey(OWN)]: JSON.stringify(draft) });

describe('hasKeptDraft', () => {
	it('is true for a kept draft with something in it', () => {
		expect(hasKeptDraft(OWN, kept({ ...blank, games: [{ a: '11', b: '' }] }), TODAY)).toBe(true);
		expect(hasKeptDraft(OWN, kept({ ...blank, playedOn: '2026-04-30' }), TODAY)).toBe(true);
	});

	it('is false for a blank draft, none at all, or another code', () => {
		expect(hasKeptDraft(OWN, kept(blank), TODAY)).toBe(false);
		expect(hasKeptDraft(OWN, memory(), TODAY)).toBe(false);
		expect(hasKeptDraft('P-TEST-0002', kept({ ...blank, scoreCap: '15' }), TODAY)).toBe(false);
	});

	it('is false for stored text that is not a draft, and never throws', () => {
		expect(hasKeptDraft(OWN, memory({ [draftKey(OWN)]: 'not json' }), TODAY)).toBe(false);
		const blocked = createDraftStore(() => {
			throw new Error('blocked');
		});
		expect(hasKeptDraft(OWN, blocked, TODAY)).toBe(false);
	});
});
