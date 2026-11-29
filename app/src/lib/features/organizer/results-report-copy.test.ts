/**
 * Defect F10: the plan keeps every string of the organizer screens in `copy.ts`, but the report
 * wrote some of its own, and `copy.ts` kept a string nothing used. Reads the sources.
 */
import { describe, expect, it } from 'vitest';
import report from './components/results-report.svelte?raw';
import copy from './copy.ts?raw';

describe('results report copy', () => {
	it.each([
		["'Duplicates'"],
		['title="Summary"'],
		['region="Rows table"'],
		['>Location<'],
		[' points<']
	])('has no %s of its own', (literal) => {
		expect(report).not.toContain(literal);
	});

	it('heads its columns from copy.ts', () => {
		expect(report).not.toMatch(/<TableHead>\s*[A-Za-z]/);
	});

	it('keeps no unused string in copy.ts', () => {
		expect(copy).not.toContain('NO_FAILED_ROWS');
	});
});
