import { describe, expect, it } from 'vitest';

// Nothing on the Community page may call the engine's predictions accurate or proven, or ask a
// player to trust them (frontend#794, hard rule 3).
const files = import.meta.glob<string>(['./*.ts', './*.svelte', '!./*.test.ts'], {
	eager: true,
	query: '?raw',
	import: 'default'
});

describe("the feature's own files", () => {
	it('are read', () => {
		expect(Object.keys(files)).toContain('./predictions.ts');
		expect(Object.keys(files)).toContain('./community-page.svelte');
	});

	it.each(Object.entries(files))('%s makes no claim about how good the engine is', (_, text) => {
		expect(text).not.toMatch(/accura|proven|\btrust|confiden/i);
	});
});
