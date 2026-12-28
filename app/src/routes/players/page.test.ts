import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireSession = vi.fn(async () => 'player@example.com');
vi.mock('#lib/features/auth/index.js', () => ({ requireSession }));

const { load } = await import('./+page.js');

type Load = (event: { url: URL }) => Promise<unknown>;
const run = (search: string) =>
	(load as unknown as Load)({ url: new URL(`http://localhost/players${search}`) });

beforeEach(() => requireSession.mockClear());

describe('/players load', () => {
	it('needs a session', async () => {
		await run('');
		expect(requireSession).toHaveBeenCalledTimes(1);
	});

	it('opens with no search text, on Doubles everywhere', async () => {
		expect(await run('')).toEqual({ q: '', format: 'doubles', area: 'everywhere' });
	});

	it('reads the search text, the format and the area choice from the address', async () => {
		expect(await run('?q=kit&format=singles&area=city')).toEqual({
			q: 'kit',
			format: 'singles',
			area: 'city'
		});
	});

	it('still opens from the old ?view=rankings address, ignoring the view', async () => {
		expect(await run('?view=rankings&format=singles')).toEqual({
			q: '',
			format: 'singles',
			area: 'everywhere'
		});
	});

	it('reads the search by place, and nothing about the place itself', async () => {
		expect(await run('?by=place&region=Texas&city=Austin&name=kit')).toEqual({
			by: 'place',
			q: '',
			format: 'doubles',
			area: 'everywhere'
		});
		expect(await run('?by=Texas')).toMatchObject({ by: undefined });
	});

	it('never reads a place from the address: a typed region reads as everywhere', async () => {
		expect(await run('?format=singles&region=Quenmarch')).toEqual({
			q: '',
			format: 'singles',
			area: 'everywhere'
		});
		expect(await run('?area=Quenmarch')).toMatchObject({ area: 'everywhere' });
	});
});
