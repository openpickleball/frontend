/**
 * MOCK ONLY. Made-up profile pictures: a colored square with one shape on it, drawn as SVG from
 * the player's code and the picture's version. No photo and no face (hard rule 1). The real
 * backend serves square WebP; an `<img>` renders either.
 */

/** The sizes the backend keeps: `small` is 128 pixels, `large` 512. */
export const PICTURE_SIZES = ['128', '512'] as const;
export type PictureSize = (typeof PICTURE_SIZES)[number];

/** Background and shape colors, in pairs that stand apart. */
const PALETTE: readonly (readonly [background: string, shape: string])[] = [
	['#1f6f5c', '#f2c14e'],
	['#3d348b', '#f7b801'],
	['#b33f40', '#f4e9cd'],
	['#2b59c3', '#ffd6a5'],
	['#5f0f40', '#9ad1d4'],
	['#386641', '#f2e8cf']
];

const SHAPES: readonly string[] = [
	'<circle cx="50" cy="50" r="28" fill="{shape}"/>',
	'<rect x="26" y="26" width="48" height="48" transform="rotate(45 50 50)" fill="{shape}"/>',
	'<polygon points="50,20 80,76 20,76" fill="{shape}"/>'
];

/** A small stable hash, so the same code and version always draw the same picture. */
function hash(text: string): number {
	let value = 0;
	for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
	return value;
}

/** The made-up picture of a player's code and picture version, as SVG text, in one size. */
export function pictureSvg(code: string, version: string, size: PictureSize): string {
	const seed = hash(`${code}:${version}`);
	const [background, shape] = PALETTE[seed % PALETTE.length];
	const figure = SHAPES[Math.floor(seed / PALETTE.length) % SHAPES.length].replace(
		'{shape}',
		shape
	);
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">` +
		`<rect width="100" height="100" fill="${background}"/>${figure}</svg>`
	);
}
