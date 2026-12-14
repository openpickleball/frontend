import { describe, expect, it } from 'vitest';
import { isPreview, previewQuery } from './preview.js';

const url = (search: string) => new URL(`http://localhost/players/P-4RWN-8TQ3/insights${search}`);

describe('isPreview', () => {
	it('is on for the value 1 only', () => {
		expect(isPreview(url('?preview=1'))).toBe(true);
		expect(isPreview(url('?format=singles&preview=1'))).toBe(true);
		for (const search of ['', '?preview', '?preview=', '?preview=0', '?preview=true']) {
			expect(isPreview(url(search)), search).toBe(false);
		}
	});
});

describe('previewQuery', () => {
	it('adds the preview to a query, after the format', () => {
		expect(previewQuery('', true)).toBe('?preview=1');
		expect(previewQuery('?format=singles', true)).toBe('?format=singles&preview=1');
	});

	it('leaves the query as it is without a preview', () => {
		expect(previewQuery('', false)).toBe('');
		expect(previewQuery('?format=singles', false)).toBe('?format=singles');
	});
});
