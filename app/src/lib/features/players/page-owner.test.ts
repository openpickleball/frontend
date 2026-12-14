import { describe, expect, it, vi } from 'vitest';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { PageOwner } from './page-owner.svelte.js';
import type { MyPlayer } from './types.js';

// Whose page it is: yours or another player's. Made-up players.

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const TAMSIN = code('tamsin');
const OREN = code('oren');

const failure = (more: Partial<AppErrorFields> = {}) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'server_error',
		message: '',
		fields: {},
		...more
	});
const fails = async () => {
	throw failure();
};

/** A page whose address, account and known code a test can change. */
function setup({
	page = TAMSIN,
	asked = true,
	known = null as string | null,
	fetchMyPlayer = async () => ({ code: TAMSIN }) as MyPlayer,
	isOwnPlayer = async () => true
}: {
	page?: string;
	asked?: boolean;
	known?: string | null;
	fetchMyPlayer?: () => Promise<MyPlayer | 'none'>;
	isOwnPlayer?: (code: string) => Promise<boolean>;
} = {}) {
	const at = { page, asked, known, account: 'player@example.com' as string | null };
	const deps = { fetchMyPlayer: vi.fn(fetchMyPlayer), isOwnPlayer: vi.fn(isOwnPlayer) };
	const owner = new PageOwner({
		code: () => at.page,
		asked: () => at.asked,
		known: () => at.known,
		account: () => at.account,
		...deps
	});
	return { at, owner, ...deps };
}

describe('PageOwner', () => {
	it('knows at once from the code the app has, in any case or form', () => {
		for (const page of [TAMSIN, TAMSIN.toLowerCase(), TAMSIN.replaceAll('-', '')]) {
			const { owner } = setup({ page, known: TAMSIN });
			expect(owner.status).toBe('ready');
			expect(owner.own).toBe(true);
			expect(owner.viewer).toBe(TAMSIN);
			expect(owner.preview).toBe(true);
			expect(owner.viewAs).toBe('signed_in');
		}
	});

	it('follows the address in the same moment, so one page never takes the answer of another', () => {
		const { at, owner } = setup({ page: OREN, known: TAMSIN });
		expect(owner.preview).toBe(false);
		expect(owner.viewAs).toBeUndefined();
		at.page = TAMSIN;
		expect(owner.preview).toBe(true);
		at.asked = false;
		expect(owner.preview).toBe(false);
		expect(owner.yours).toBe(true);
	});

	it('is loading until your player is read, then ready', async () => {
		const { owner, isOwnPlayer } = setup();
		expect(owner.status).toBe('loading');
		expect(owner.held).toBe('loading');
		expect(owner.own).toBe(false);
		await owner.find();
		expect(owner.status).toBe('ready');
		expect(owner.own).toBe(true);
		expect(isOwnPlayer).not.toHaveBeenCalled();
	});

	it('is ready, and nobody is you, with no player', async () => {
		const { owner } = setup({ fetchMyPlayer: async () => 'none' });
		await owner.find();
		expect(owner.status).toBe('ready');
		expect(owner.own).toBe(false);
		expect(owner.viewer).toBeNull();
	});

	it('asks the backend with one preview read when your player cannot be read', async () => {
		const { owner, isOwnPlayer } = setup({ page: TAMSIN.toLowerCase(), fetchMyPlayer: fails });
		await owner.find();
		expect(isOwnPlayer.mock.calls).toEqual([[TAMSIN.toLowerCase()]]);
		expect(owner.own).toBe(true);
		expect(owner.viewer).toBe(TAMSIN);
	});

	it('takes not yours for this page only, and asks again for another', async () => {
		const { at, owner } = setup({
			page: OREN,
			fetchMyPlayer: fails,
			isOwnPlayer: async (asked) => asked === TAMSIN
		});
		await owner.find();
		expect(owner.status).toBe('ready');
		expect(owner.own).toBe(false);
		at.page = TAMSIN;
		expect(owner.status).toBe('loading');
		await owner.find();
		expect(owner.own).toBe(true);
	});

	it('fails, never as your own view, when that read fails too, and asks again on a retry', async () => {
		let down = true;
		const { owner } = setup({
			fetchMyPlayer: fails,
			isOwnPlayer: async () => {
				if (down) throw failure({ code: 'agreements_required', status: 403, kind: 'forbidden' });
				return true;
			}
		});
		await owner.find();
		expect(owner.held).toBe('failed');
		expect(owner.errorCode).toBe('agreements_required');
		expect(owner.yours).toBe(false);
		down = false;
		const again = owner.retry();
		expect(owner.held).toBe('loading');
		await again;
		expect(owner.held).toBe('ready');
		expect(owner.errorCode).toBeNull();
		expect(owner.preview).toBe(true);
	});

	it('never asks on a page that is not a preview, and never holds it back', async () => {
		const { at, owner, isOwnPlayer } = setup({ asked: false, fetchMyPlayer: fails });
		expect(owner.held).toBe('ready');
		await owner.find();
		expect(isOwnPlayer).not.toHaveBeenCalled();
		expect(owner.held).toBe('ready');
		expect(owner.own).toBe(false);
		// The same page as a preview has to ask.
		at.asked = true;
		expect(owner.held).toBe('loading');
		await owner.find();
		expect(owner.preview).toBe(true);
	});

	it('starts again for another account', async () => {
		const { at, owner, fetchMyPlayer } = setup();
		await owner.find();
		at.account = 'oren@example.com';
		expect(owner.status).toBe('loading');
		expect(owner.own).toBe(false);
		fetchMyPlayer.mockResolvedValue({ code: OREN } as MyPlayer);
		await owner.find();
		expect(owner.status).toBe('ready');
		expect(owner.own).toBe(false);
	});

	it('drops a late answer', async () => {
		const answers: ((player: MyPlayer) => void)[] = [];
		const { owner } = setup({
			fetchMyPlayer: () => new Promise((resolve) => answers.push(resolve))
		});
		const first = owner.find();
		const second = owner.find();
		answers[1]({ code: OREN } as MyPlayer);
		await second;
		answers[0]({ code: TAMSIN } as MyPlayer);
		await first;
		expect(owner.viewer).toBe(OREN);

		const { owner: gone, isOwnPlayer } = setup({ fetchMyPlayer: fails });
		const late = gone.find();
		gone.cancel();
		await late;
		expect(isOwnPlayer).not.toHaveBeenCalled();
		expect(gone.status).toBe('loading');
	});

	it('keeps the preview in its links until it knows the page is not yours', async () => {
		const { at, owner } = setup();
		expect(owner.query('?format=singles')).toBe('?format=singles&preview=1');
		await owner.find();
		expect(owner.query('')).toBe('?preview=1');
		at.page = OREN;
		expect(owner.query('?format=singles')).toBe('?format=singles');
		at.page = TAMSIN;
		at.asked = false;
		expect(owner.query('')).toBe('');
	});
});
