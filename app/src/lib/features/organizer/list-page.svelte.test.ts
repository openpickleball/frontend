/** The read-and-guard state of the Members and Platforms pages. Made-up rows only. */
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { flushSync } from 'svelte';
import { AppError } from '#lib/api/index.js';
import ListHost, { type Host } from './components/list-page-host.svelte';
import type { ListPage } from './list-page.svelte.js';
import { AccountChanged } from './services.js';

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((yes, no) => ([resolve, reject] = [yes, no]));
	return { promise, resolve, reject };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const fail = (code: string, kind: 'server' | 'forbidden' = 'server') =>
	new AppError({
		kind,
		status: kind === 'forbidden' ? 403 : 500,
		code,
		message: 'x',
		fields: {}
	});

function mount(reads: Array<Promise<string[]>>, view: Host['view'] = 'list') {
	const host = $state<Host>({ view });
	let calls = 0;
	let page!: ListPage<string>;
	const read = () => reads[calls++] ?? Promise.resolve(['extra']);
	const screen = render(ListHost, {
		read,
		host,
		onpage: (made: ListPage<string>) => (page = made)
	});
	return { host, screen, calls: () => calls, page: () => page };
}

describe('ListPage reads', () => {
	it('reads once when it shows the list', async () => {
		const m = mount([Promise.resolve(['a', 'b'])]);
		await settle();
		expect(m.page().rows).toEqual(['a', 'b']);
		expect(m.calls()).toBe(1);
	});

	it('drops the answer of an older read when a newer one started', async () => {
		const first = deferred<string[]>();
		const second = deferred<string[]>();
		const m = mount([first.promise, second.promise]);
		await settle();
		void m.page().load();
		second.resolve(['new']);
		await settle();
		first.resolve(['old']);
		await settle();
		expect(m.page().rows).toEqual(['new']);
	});

	it('drops the failure of an older read when a newer one started', async () => {
		const first = deferred<string[]>();
		const second = deferred<string[]>();
		const m = mount([first.promise, second.promise]);
		await settle();
		void m.page().load();
		second.resolve(['new']);
		await settle();
		first.reject(fail('x'));
		await settle();
		expect(m.page().loadFailure).toBeNull();
		expect(m.page().rows).toEqual(['new']);
	});

	it('reads again when a change lands while a read is out, and keeps the change meanwhile', async () => {
		const first = deferred<string[]>();
		const second = deferred<string[]>();
		const m = mount([first.promise, second.promise]);
		await settle();
		m.page().setRows(['changed']);
		expect(m.page().rows).toEqual(['changed']);
		expect(m.calls()).toBe(2);
		first.resolve(['older']);
		await settle();
		expect(m.page().rows).toEqual(['changed']);
		second.resolve(['fresh']);
		await settle();
		expect(m.page().rows).toEqual(['fresh']);
	});

	it('does not read again for a change when no read is out', async () => {
		const m = mount([Promise.resolve(['a'])]);
		await settle();
		m.page().setRows(['b']);
		await settle();
		expect(m.calls()).toBe(1);
		expect(m.page().rows).toEqual(['b']);
	});

	it('does nothing with an answer after the page is gone', async () => {
		const first = deferred<string[]>();
		const m = mount([first.promise]);
		await settle();
		const page = m.page();
		await (await m.screen).unmount();
		first.resolve(['late']);
		await settle();
		expect(page.destroyed).toBe(true);
		expect(page.rows).toBeNull();
	});

	it('does nothing with a failure after the page is gone', async () => {
		const first = deferred<string[]>();
		const m = mount([first.promise]);
		await settle();
		const page = m.page();
		await (await m.screen).unmount();
		first.reject(fail('x'));
		await settle();
		expect(page.loadFailure).toBeNull();
	});

	it('shows nothing for an answer that is for another account', async () => {
		const m = mount([Promise.reject(new AccountChanged())]);
		await settle();
		expect(m.page().loadFailure).toBeNull();
		expect(m.page().rows).toBeNull();
		expect(m.page().needsTwoFactor).toBe(false);
	});

	it('keeps a failure, and clears it when the list is read again', async () => {
		const m = mount([Promise.reject(fail('boom')), Promise.resolve(['a'])]);
		await settle();
		expect(m.page().loadFailure).toEqual({ kind: 'server', code: 'boom' });
		await m.page().loadAgain();
		await settle();
		expect(m.page().loadFailure).toBeNull();
		expect(m.page().rows).toEqual(['a']);
	});

	it('clears an earlier failure for a list that was just read', async () => {
		const m = mount([Promise.reject(fail('boom'))]);
		await settle();
		m.page().showFresh(['a']);
		expect(m.page().loadFailure).toBeNull();
		expect(m.page().rows).toEqual(['a']);
	});
});

describe('ListPage two-factor and views', () => {
	it('asks for two-factor on mfa_required, and drops an older answer that lands after', async () => {
		const first = deferred<string[]>();
		const second = deferred<string[]>();
		const m = mount([first.promise, second.promise]);
		await settle();
		void m.page().load();
		second.reject(fail('mfa_required', 'forbidden'));
		await settle();
		expect(m.page().needsTwoFactor).toBe(true);
		first.resolve(['old']);
		await settle();
		expect(m.page().rows).toBeNull();
	});

	it('reads nothing for the two-factor view, and drops a read that was out', async () => {
		const first = deferred<string[]>();
		const m = mount([first.promise]);
		await settle();
		m.host.view = 'two-factor';
		flushSync();
		await settle();
		expect(m.page().needsTwoFactor).toBe(true);
		first.resolve(['late']);
		await settle();
		expect(m.page().rows).toBeNull();
		expect(m.calls()).toBe(1);
	});

	it('drops the rows and a read that is out for the manager view, with no read', async () => {
		const first = deferred<string[]>();
		const m = mount([first.promise]);
		await settle();
		m.host.view = 'manager';
		flushSync();
		await settle();
		first.resolve(['late']);
		await settle();
		expect(m.page().rows).toBeNull();
		expect(m.page().needsTwoFactor).toBe(false);
		expect(m.calls()).toBe(1);
	});

	it('waits with no read until the view is known, then reads', async () => {
		const m = mount([Promise.resolve(['a'])], null);
		await settle();
		expect(m.calls()).toBe(0);
		m.host.view = 'list';
		flushSync();
		await settle();
		expect(m.page().rows).toEqual(['a']);
	});

	it('leaves the two-factor prompt when the view is the list again', async () => {
		const m = mount([Promise.resolve(['a'])], 'two-factor');
		await settle();
		expect(m.page().needsTwoFactor).toBe(true);
		m.host.view = 'list';
		flushSync();
		await settle();
		expect(m.page().needsTwoFactor).toBe(false);
		expect(m.page().rows).toEqual(['a']);
	});
});

describe('ListPage notice and focus', () => {
	it('makes each announcement a new message', async () => {
		const m = mount([Promise.resolve([])]);
		m.page().announce('One');
		m.page().announce('Two', 'More');
		expect(m.page().done).toEqual({ count: 2, title: 'Two', text: 'More' });
	});

	it('gives focus back to the button that opened the confirm', async () => {
		const m = mount([Promise.resolve([])]);
		const button = document.body.appendChild(document.createElement('button'));
		m.page().opened(button);
		m.page().closed();
		expect(document.activeElement).toBe(button);
		button.remove();
	});

	it('gives focus to the content when the button is gone', async () => {
		const m = mount([Promise.resolve([])]);
		const button = document.createElement('button');
		m.page().opened(button);
		m.page().closed();
		expect(document.activeElement).toBe(m.page().content);
	});

	it('gives focus to the content after two-factor is asked for', async () => {
		const m = mount([Promise.resolve([])]);
		const button = document.body.appendChild(document.createElement('button'));
		m.page().opened(button);
		m.page().mfaRequired();
		m.page().closed();
		expect(document.activeElement).toBe(m.page().content);
		expect(m.page().needsTwoFactor).toBe(true);
		button.remove();
	});

	it('forgets where to go after a new confirm opens', async () => {
		const m = mount([Promise.resolve([])]);
		const button = document.body.appendChild(document.createElement('button'));
		m.page().focusContentAfter();
		m.page().opened(button);
		m.page().closed();
		expect(document.activeElement).toBe(button);
		button.remove();
	});

	it('focuses the notice after a change, when there is one', async () => {
		const m = mount([Promise.resolve([])]);
		const notice = document.body.appendChild(document.createElement('div'));
		notice.tabIndex = -1;
		m.page().notice = notice;
		m.page().focusNoticeAfter();
		m.page().closed();
		expect(document.activeElement).toBe(notice);
		notice.remove();
	});
});
