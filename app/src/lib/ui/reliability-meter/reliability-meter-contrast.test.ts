import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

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

// The ring sits on the page, or on a Simple button's surface in Find a player's results.
const cases = ['primary', 'surface'].flatMap((background) =>
	(['light', 'dark'] as const).map((theme) => ({ background, theme }))
);

describe('the ring of a strong ReliabilityMeter (frontend#764)', () => {
	it.each(cases)(
		'draws its empty parts at 3 to 1 or more on $background in the $theme theme',
		({ background, theme }) => {
			expect(contrast(token('faint')[theme], token(background)[theme])).toBeGreaterThanOrEqual(3);
		}
	);
});
