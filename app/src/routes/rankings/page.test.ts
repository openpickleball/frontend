import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireSession = vi.fn(async () => 'player@example.com');
vi.mock('#lib/features/auth/index.js', () => ({ requireSession }));

const { load } = await import('./+page.js');

type Load = (event: { url: URL }) => Promise<unknown>;
const run = (search: string) =>
	(load as unknown as Load)({ url: new URL(`http://localhost/rankings${search}`) });

beforeEach(() => requireSession.mockClear());

describe('/rankings load', () => {
	it('needs a session, as /players does', async () => {
		await run('?format=singles');
		expect(requireSession).toHaveBeenCalledTimes(1);
		expect(String((requireSession.mock.calls[0] as unknown[])[0])).toBe(
			'http://localhost/rankings?format=singles'
		);
	});

	it('reads the format and the area choice from the address', async () => {
		expect(await run('?format=singles&area=city')).toEqual({ format: 'singles', area: 'city' });
		expect(await run('?area=region')).toEqual({ format: 'doubles', area: 'region' });
	});

	it('never reads a place from the address: a typed region reads as everywhere', async () => {
		expect(await run('?format=singles&region=Quenmarch')).toEqual({
			format: 'singles',
			area: 'everywhere'
		});
		expect(await run('?area=Quenmarch')).toEqual({ format: 'doubles', area: 'everywhere' });
	});

	it('opens on Doubles everywhere, and reads any other format as Doubles', async () => {
		expect(await run('')).toEqual({ format: 'doubles', area: 'everywhere' });
		expect(await run('?format=mixed_doubles')).toEqual({ format: 'doubles', area: 'everywhere' });
	});
});
