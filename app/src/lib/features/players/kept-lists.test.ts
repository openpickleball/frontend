import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { session } from '#lib/features/auth/index.js';
import { forgetKeptLists, keepList, listStamp, newListKey, recallList } from './kept-lists.js';

const list = { rows: ['Wren Hollis'] };

beforeEach(forgetKeptLists);

describe('kept lists', () => {
	it('gives a list back under its key, for the same stamp only', () => {
		const key = newListKey();
		keepList(key, '0 quill@example.com', list);
		expect(recallList(key, '0 quill@example.com')).toBe(list);
		expect(recallList(key, '0 wren@example.com')).toBeNull();
		expect(recallList(key, '1 quill@example.com')).toBeNull();
		expect(recallList(key, null)).toBeNull();
		expect(recallList(newListKey(), '0 quill@example.com')).toBeNull();
	});

	it('forgets every list', () => {
		const key = newListKey();
		keepList(key, '0 quill@example.com', list);
		forgetKeptLists();
		expect(recallList(key, '0 quill@example.com')).toBeNull();
	});
});

describe('listStamp', () => {
	afterEach(() => session.reset());

	it('names the account and its saves, and is null with nobody signed in', () => {
		expect(listStamp()).toBeNull();
		session.apply({ status: 'signed_in', email: 'quill@example.com' });
		expect(listStamp()).toMatch(/^\d+ quill@example\.com$/);
	});
});
