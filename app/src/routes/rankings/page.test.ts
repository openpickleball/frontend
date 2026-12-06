import { describe, expect, it } from 'vitest';
import { load } from './+page.js';

type Load = (event: { url: URL }) => unknown;
const run = (search: string) => {
	try {
		(load as unknown as Load)({ url: new URL(`http://localhost/rankings${search}`) });
	} catch (thrown) {
		return thrown as { status: number; location: string };
	}
	throw new Error('no redirect');
};

describe('/rankings', () => {
	it('redirects to the Rankings view of Players', () => {
		expect(run('')).toMatchObject({ status: 308, location: '/players?view=rankings' });
	});

	it('keeps the format and area, and drops anything else', () => {
		expect(run('?format=singles&area=city&region=Quenmarch')).toMatchObject({
			location: '/players?view=rankings&format=singles&area=city'
		});
	});
});
