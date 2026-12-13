import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadPage } from './page-load';

afterEach(() => vi.unstubAllGlobals());

describe('loadPage', () => {
	it('loads the address from the server, in place of this page in the history', () => {
		const replace = vi.fn();
		const assign = vi.fn();
		vi.stubGlobal('window', { location: { replace, assign } });
		loadPage('/oauth/authorize/?client_id=made-up');
		expect(replace.mock.calls).toEqual([['/oauth/authorize/?client_id=made-up']]);
		expect(assign).not.toHaveBeenCalled();
	});
});
