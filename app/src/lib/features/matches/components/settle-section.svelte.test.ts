import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { sampleMatch } from '../testing.js';
import SettleSection from './settle-section.svelte';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const CODE = sampleMatch({ status: 'disputed' }).code;

describe('SettleSection', () => {
	it('says the organizer can settle it and offers confirm or void, and a correction', async () => {
		const screen = await render(SettleSection, { code: CODE, onconflict: () => {} });
		const section = page.getByRole('region', { name: 'Settle this dispute' });
		await expect.element(section).toBeVisible();
		await expect
			.element(section.getByText("As this event's organizer, you can settle this dispute."))
			.toBeVisible();
		await expect.element(section.getByRole('button', { name: 'Confirm or void' })).toBeVisible();
		await expect
			.element(section.getByRole('link', { name: 'Correct the score' }))
			.toHaveAttribute('href', `/matches/${CODE}/settle`);
		expect(screen.container.textContent).not.toMatch(/moderator|OPEN rating/i);
	});
});
