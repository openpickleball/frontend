/** A list read a page at a time (`EventMatches`, `EventUploads`): the reads, and what is dropped. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { PagedList } from './paged-list.svelte.js';
import { AccountChanged } from './services.js';

type Page = { items: string[]; count: number };
let read: ReturnType<typeof vi.fn<(offset: number) => Promise<Page>>>;
let list: PagedList<string>;

beforeEach(() => {
	read = vi.fn<(offset: number) => Promise<Page>>();
	list = new PagedList((offset) => read(offset), 2);
});

describe('PagedList', () => {
	it('reads a page, then the older and the newer one', async () => {
		read.mockImplementation(async (offset) => ({ items: [`item ${offset}`], count: 5 }));
		expect(list.status).toBe('loading');
		await list.load(0);
		expect(list).toMatchObject({ status: 'ready', items: ['item 0'], count: 5, offset: 0 });
		await list.older();
		expect(list).toMatchObject({ items: ['item 2'], offset: 2 });
		await list.newer();
		expect(list).toMatchObject({ items: ['item 0'], offset: 0 });
	});

	it('gives the kind of an error, and reads the same page again', async () => {
		read.mockRejectedValueOnce(
			new AppError({ kind: 'network', status: null, code: 'x', message: 'x', fields: {} })
		);
		await list.load(4);
		expect(list).toMatchObject({ status: 'error', errorKind: 'network' });
		read.mockResolvedValueOnce({ items: ['e'], count: 5 });
		expect(await list.retry()).toBe(true);
		expect(read).toHaveBeenLastCalledWith(4);
		expect(list.status).toBe('ready');
	});

	it('drops an answer that a newer read replaced, and every one after the page went', async () => {
		const answers: ((page: Page) => void)[] = [];
		read.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
		const first = list.load(0);
		const second = list.load(2);
		answers[1]({ items: ['new'], count: 3 });
		answers[0]({ items: ['old'], count: 3 });
		expect([await first, await second]).toEqual([false, true]);
		expect(list.items).toEqual(['new']);
		const third = list.load(0);
		list.stop();
		answers[2]({ items: ['late'], count: 3 });
		expect(await third).toBe(false);
		expect(list.items).toEqual(['new']);
	});

	it('says nothing for an account that is gone', async () => {
		read.mockRejectedValue(new AccountChanged());
		expect(await list.load(0)).toBe(false);
		expect(list.status).toBe('loading');
	});
});
