import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHART_BACKGROUNDS, CHART_CLASSES, CHART_TONES } from './colors.js';

// The color tokens, read from the app's styles, so the check follows any change to them.
const css = readFileSync(new URL('../../../routes/layout.css', import.meta.url), 'utf8');

/** A token's value in each theme: ivory (light) and black (dark). */
function token(name: string): { light: string; dark: string } {
	const match = new RegExp(`--color-${name}:\\s*([^;]+);`).exec(css);
	if (!match) throw new Error(`No token ${name}`);
	const value = match[1].replace(/\s+/g, ' ').trim();
	const alias = /^var\(--color-([a-z-]+)\)$/.exec(value);
	if (alias) return token(alias[1]);
	const pair = /^light-dark\(\s*(#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\s*\)$/i.exec(value);
	if (!pair) throw new Error(`Token ${name} is not a light-dark pair`);
	return { light: pair[1], dark: pair[2] };
}

/** WCAG relative luminance of a #rrggbb color. */
function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
	const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (high + 0.05) / (low + 0.05);
}

describe('chart colors', () => {
	const cases = Object.entries(CHART_TONES).flatMap(([tone, classes]) =>
		CHART_BACKGROUNDS.flatMap((background) =>
			(['light', 'dark'] as const).map((theme) => ({
				tone,
				token: classes.token,
				background,
				theme
			}))
		)
	);

	it.each(cases)(
		'the $tone mark reaches 3 to 1 on $background in the $theme theme',
		({ token: name, background, theme }) => {
			expect(contrast(token(name)[theme], token(background)[theme])).toBeGreaterThanOrEqual(3);
		}
	);

	it('uses only the existing tokens, with class names that name them', () => {
		for (const classes of Object.values(CHART_TONES)) {
			expect(() => token(classes.token)).not.toThrow();
			expect([classes.fill, classes.stroke, classes.swatch]).toEqual([
				`fill-${classes.token}`,
				`stroke-${classes.token}`,
				`bg-${classes.token}`
			]);
		}
		for (const name of Object.values(CHART_CLASSES)) {
			expect(() => token(name.replace(/^(fill|stroke)-/, ''))).not.toThrow();
		}
	});

	it('keeps neutral and subtle marks apart in both themes', () => {
		// The two parts of a two-part bar sit side by side, so they reach 3 to 1 against each
		// other too. Words still say which part is which.
		for (const theme of ['light', 'dark'] as const) {
			expect(
				contrast(token(CHART_TONES.neutral.token)[theme], token(CHART_TONES.subtle.token)[theme])
			).toBeGreaterThanOrEqual(3);
		}
	});
});
