/**
 * Reads the text back out of a drawn `QrCode`, for tests (frontend#898). It works from the drawn
 * path alone and shares no code with the library that made it. Only the small sizes (versions 1 to
 * 3, with one block of data) and byte text, and no error correction, since nothing is damaged.
 */
const MASKS: ((r: number, c: number) => number)[] = [
	(r, c) => (r + c) % 2,
	(r) => r % 2,
	(_, c) => c % 3,
	(r, c) => (r + c) % 3,
	(r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2,
	(r, c) => ((r * c) % 2) + ((r * c) % 3),
	(r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2,
	(r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2
];
const LEVELS = ['M', 'L', 'H', 'Q'];

export type ReadQr = { text: string; level: string; quietZone: number };

/** `path` and `viewBox` are the attributes of the code's `<path>` and `<svg>`. */
export function readQr(path: string, viewBox: string): ReadQr {
	const cells = [...path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map(([, x, y]) => [+x, +y]);
	const quietZone = Math.min(...cells.flat());
	const size = +viewBox.split(' ')[2] - 2 * quietZone;
	const version = (size - 17) / 4;
	if (![1, 2, 3].includes(version)) throw new Error(`Can't read a QR code ${size} modules wide.`);
	const dark = new Set(cells.map(([x, y]) => `${y - quietZone},${x - quietZone}`));
	const at = (r: number, c: number) => (dark.has(`${r},${c}`) ? 1 : 0);

	// The five bits that name the error correction level and the mask, beside the first corner.
	const format = [0, 1, 2, 3, 4].reduce((bits, c) => bits * 2 + at(8, c), 0) ^ 0b10101;
	const level = LEVELS[format >> 3];
	if (version === 3 && (level === 'Q' || level === 'H')) throw new Error('Two blocks of data.');
	const mask = MASKS[format & 7];

	const fixed = (r: number, c: number) =>
		(r < 9 && (c < 9 || c >= size - 8)) ||
		(r >= size - 8 && c < 9) ||
		r === 6 ||
		c === 6 ||
		(version > 1 && Math.abs(r - (size - 7)) <= 2 && Math.abs(c - (size - 7)) <= 2);

	// Two columns at a time from the right, up and then down, past the timing column.
	const bits: number[] = [];
	let up = true;
	for (let right = size - 1; right > 0; right -= 2) {
		if (right === 6) right = 5;
		for (let step = 0; step < size; step++) {
			const r = up ? size - 1 - step : step;
			for (const c of [right, right - 1]) {
				if (!fixed(r, c)) bits.push(at(r, c) ^ (mask(r, c) === 0 ? 1 : 0));
			}
		}
		up = !up;
	}
	const number = (from: number, length: number) =>
		bits.slice(from, from + length).reduce((all, bit) => all * 2 + bit, 0);
	if (number(0, 4) !== 0b0100) throw new Error('Not byte text.');
	const bytes = Array.from({ length: number(4, 8) }, (_, i) => number(12 + i * 8, 8));
	return { text: new TextDecoder().decode(new Uint8Array(bytes)), level, quietZone };
}
