import { describe, expect, it } from 'vitest';
import { httpsAddress, linkHandle } from './link-values';

describe('linkHandle', () => {
	const handle = 'aB3_-'.padEnd(43, 'x');

	it('takes a handle as the backend makes them', () => {
		expect(linkHandle(handle)).toBe(handle);
	});

	it.each([null, '', 'short', `${handle}x`, handle.replace('_', '/'), `../${handle.slice(3)}`])(
		'is null for %j, which no request can have',
		(raw) => {
			expect(linkHandle(raw)).toBeNull();
		}
	);
});

describe('httpsAddress', () => {
	it('takes an https address as it is, with its query', () => {
		const address = 'https://planner.example/back?code=a%2Bb&state=c%2F%3D&iss=https%3A%2F%2Fx';
		expect(httpsAddress(address)).toBe(address);
	});

	it.each([
		'http://planner.example/back',
		'javascript:alert(1)',
		'data:text/html,hello',
		'planner://back?code=x',
		'//planner.example/back',
		'/link/consent',
		'https://',
		'',
		null,
		undefined,
		{ href: 'https://planner.example/' }
	])('is null for %j', (raw) => {
		expect(httpsAddress(raw)).toBeNull();
	});
});
