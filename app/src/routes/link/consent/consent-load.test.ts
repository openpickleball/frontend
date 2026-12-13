import { describe, expect, it } from 'vitest';
import { load } from './+page';

type LoadEvent = Parameters<typeof load>[0];
const loaded = (search: string) =>
	load({ url: new URL(`http://localhost/link/consent${search}`) } as LoadEvent);

describe('the load of /link/consent', () => {
	it('gives the handle from the address', async () => {
		const handle = 'a'.repeat(43);
		expect(await loaded(`?request=${handle}`)).toEqual({ request: handle });
	});

	it.each(['', '?request=', '?request=../../me', '?handle=x'])(
		'gives null for %j, which has no request to ask for',
		async (search) => {
			expect(await loaded(search)).toEqual({ request: null });
		}
	);
});
