import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import SimpleViewSetting from './simple-view-setting.svelte';

// Not offered, as in a build before frontend#764 released Simple view.
vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: false
}));
describe('the Display section where Simple view is not offered', () => {
	it('shows nothing', async () => {
		const screen = await render(SimpleViewSetting);
		expect(screen.container.textContent?.trim()).toBe('');
		expect(page.getByRole('switch').elements()).toHaveLength(0);
	});
});
