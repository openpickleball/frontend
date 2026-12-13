import { beforeEach, describe, expect, it, vi } from 'vitest';
import { goto } from '$app/navigation';
import { goAfterSignIn } from './navigation';
import { loadPage } from './page-load';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
vi.mock('./page-load', () => ({ loadPage: vi.fn() }));
const mockedGoto = vi.mocked(goto);
const mockedLoad = vi.mocked(loadPage);

beforeEach(() => {
	mockedGoto.mockReset();
	mockedGoto.mockResolvedValue(undefined);
	mockedLoad.mockReset();
});

describe('goAfterSignIn with next at the authorize address (frontend#520)', () => {
	it('loads the address from the server, once, and never asks the app router', async () => {
		const next = '/oauth/authorize/?client_id=made-up&state=abc%2B%2F%3D';
		await goAfterSignIn(new URLSearchParams({ next }));
		expect(mockedLoad.mock.calls).toEqual([[next]]);
		expect(mockedGoto).not.toHaveBeenCalled();
	});

	it.each([
		['/oauth/authorize', '/oauth/authorize'],
		['/oauth/token/', '/oauth/token/'],
		['/matches', '/matches'],
		['//evil.example/oauth/authorize/', '/'],
		['https://evil.example/oauth/authorize/', '/']
	])('opens %j with the app router, as before', async (next, to) => {
		await goAfterSignIn(new URLSearchParams({ next }));
		expect(mockedLoad).not.toHaveBeenCalled();
		expect(mockedGoto.mock.calls).toEqual([[to]]);
	});
});
