/**
 * Review round 3, E3: a hold that started while a dialog was open (the phone Menu sheet, still
 * closing as Rankings' read was refused) skipped the focus move, and when the dialog closed focus
 * fell to the page body, so the player was never told. Once no dialog is open and focus is on the
 * body, the notice takes focus once. An open dialog keeps focus, and a pointer or a key outside
 * the dialog since the hold means the player moved on.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { AgreementsStore } from '../agreements.svelte.js';
import AgreementsNotice from './agreements-notice.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('../services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A stand-in for an open dialog, with focus on its button. */
function openDialog() {
	const dialog = document.createElement('div');
	dialog.setAttribute('role', 'dialog');
	const button = document.createElement('button');
	button.textContent = 'In the dialog';
	dialog.append(button);
	document.body.append(dialog);
	button.focus();
	return { dialog, button };
}

async function holdDuringDialog() {
	const store = new AgreementsStore();
	const screen = await render(AgreementsNotice, { store, focusOnHold: true });
	const opened = openDialog();
	store.status = 'held';
	store.pending = ['privacy_policy'];
	flushSync();
	await wait(50);
	const heading = screen.getByRole('heading', { name: 'We updated our Privacy Policy' });
	return { ...opened, heading };
}

afterEach(() => {
	for (const el of document.querySelectorAll('[role="dialog"]')) el.remove();
});

describe('AgreementsNotice when the hold starts during a dialog', () => {
	it('leaves focus in the open dialog', async () => {
		const { button } = await holdDuringDialog();
		await wait(100);
		expect(document.activeElement).toBe(button);
	});

	it('takes focus once the dialog closes and focus falls to the body', async () => {
		const { dialog, heading } = await holdDuringDialog();
		dialog.remove();
		await expect.element(heading).toHaveFocus();
	});

	it('takes focus when the dialog is replaced by another and then closes', async () => {
		const { dialog, heading } = await holdDuringDialog();
		const second = openDialog();
		dialog.remove();
		await wait(100);
		expect(document.activeElement).toBe(second.button);
		second.dialog.remove();
		await expect.element(heading).toHaveFocus();
	});

	it('leaves focus where the closing dialog returned it', async () => {
		const outside = document.createElement('button');
		outside.textContent = 'Opener';
		document.body.append(outside);
		const { dialog } = await holdDuringDialog();
		dialog.remove();
		outside.focus();
		await wait(100);
		expect(document.activeElement).toBe(outside);
		outside.remove();
	});

	for (const event of ['pointerdown', 'keydown'] as const) {
		it(`leaves focus alone after a ${event} outside the dialog`, async () => {
			const { dialog } = await holdDuringDialog();
			document.body.dispatchEvent(new Event(event, { bubbles: true }));
			dialog.remove();
			await wait(100);
			expect(document.activeElement).toBe(document.body);
		});
	}

	it('still takes focus after a key inside the dialog', async () => {
		const { dialog, button, heading } = await holdDuringDialog();
		button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		dialog.remove();
		await expect.element(heading).toHaveFocus();
	});
});
