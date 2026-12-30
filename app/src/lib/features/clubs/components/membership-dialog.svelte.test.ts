/** The dialog before a join, a leave or another home club (frontend#993). Made-up clubs only. */
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the page needs the app styles
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Membership } from '../membership.svelte.js';
import MembershipDialog from './membership-dialog.svelte';

const DANGER = /(^|\s)bg-danger(\s|$)/;

it.each([
	['join', 'Join', false],
	['home', 'Set as home club', false],
	['leave', 'Leave', true]
] as const)('%s: only leaving has the danger color', async (kind, action, danger) => {
	const membership = {
		ask: { kind, text: { title: 'Osier Lane Club?', means: ['What it means.'] } },
		open: true,
		busy: false,
		dialogProblem: '',
		confirm: vi.fn()
	} as unknown as Membership;
	const screen = await render(MembershipDialog, { membership, onclosed: vi.fn() });
	const button = screen.getByRole('button', { name: action, exact: true });
	await expect.element(button).toBeVisible();
	expect(DANGER.test(button.element().className)).toBe(danger);
});
