import { describe, expect, it } from 'vitest';
import { isIos } from './ios';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/140 Mobile';

describe('isIos', () => {
	it('knows an iPhone, an iPod and an iPad that says it is a Mac', () => {
		expect(isIos(IPHONE, 5)).toBe(true);
		expect(isIos('Mozilla/5.0 (iPod touch; CPU iPhone OS 17_0 like Mac OS X)', 5)).toBe(true);
		expect(isIos(IPAD, 5)).toBe(true);
	});

	it('does not count Android or a Mac with no touch screen', () => {
		expect(isIos(ANDROID, 5)).toBe(false);
		expect(isIos(IPAD, 0)).toBe(false);
		expect(isIos(IPAD, 1)).toBe(false);
	});
});
