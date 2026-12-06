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
		await run('?view=rankings');
		expect(requireSession).toHaveBeenCalledTimes(1);
	});

	it('opens on Search, and reads any other view as Search', async () => {
		expect(await run('')).toMatchObject({ view: 'search' });
		expect(await run('?view=other')).toMatchObject({ view: 'search' });
	});

	it('reads the Rankings view, the format and the area choice from the address', async () => {
		expect(await run('?view=rankings&format=singles&area=city')).toEqual({
			view: 'rankings',
			format: 'singles',
			area: 'city'
		});
		expect(await run('?view=rankings')).toEqual({
			view: 'rankings',
			format: 'doubles',
			area: 'everywhere'
		});
	});

	it('never reads a place from the address: a typed region reads as everywhere', async () => {
		expect(await run('?view=rankings&format=singles&region=Quenmarch')).toEqual({
			view: 'rankings',
			format: 'singles',
			area: 'everywhere'
		});
		expect(await run('?view=rankings&area=Quenmarch')).toMatchObject({ area: 'everywhere' });
	});
});
