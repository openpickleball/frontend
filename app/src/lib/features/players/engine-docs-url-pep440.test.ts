import { describe, expect, it } from 'vitest';
import { engineDocsUrl } from './ratings.js';

// The backend reports the engine's Python package version (PEP 440), and the engine tags its
// releases with it, such as v0.3.0.dev0. Made-up versions.

const at = (tag: string) =>
	`https://github.com/openpickleball/engine/blob/${tag}/docs/model.md#reliability`;

describe('engineDocsUrl with a Python package version', () => {
	it('takes dot-separated suffixes after the release', () => {
		expect(engineDocsUrl('0.3.0.dev0')).toBe(at('v0.3.0.dev0'));
		expect(engineDocsUrl('1.0.0.post1')).toBe(at('v1.0.0.post1'));
		expect(engineDocsUrl('1.0.0rc1.post2.dev3')).toBe(at('v1.0.0rc1.post2.dev3'));
	});

	it('takes hyphen-separated suffixes after the release', () => {
		expect(engineDocsUrl('1.0.0-rc.1')).toBe(at('v1.0.0-rc.1'));
		expect(engineDocsUrl('1.0.0-post-1')).toBe(at('v1.0.0-post-1'));
	});

	it('refuses empty segments and trailing separators', () => {
		for (const version of ['1.0.0-rc..1', '1a..', '1.0.0.', '1.0.0-', '1.0.0.dev0.', '1.0.0--1']) {
			expect(engineDocsUrl(version), version).toBeNull();
		}
	});
});
