import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PILOT_OPEN } from './pilot.js';

const source = readFileSync(new URL('./pilot.ts', import.meta.url), 'utf8');

describe('the pilot setting', () => {
	it("is off until OPEN's pilot opens", () => {
		expect(
			PILOT_OPEN,
			'Turn this on only in the release that opens the pilot. See "The pilot setting" in app/AGENTS.md for what else changes with it.'
		).toBe(false);
	});

	it('imports nothing, and reads no environment, address or stored value', () => {
		const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').trim();
		expect(code).toMatch(/^export const PILOT_OPEN: boolean = (true|false);$/);
	});
});
