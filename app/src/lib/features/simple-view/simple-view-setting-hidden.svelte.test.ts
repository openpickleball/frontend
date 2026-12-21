import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import SimpleViewSetting from './simple-view-setting.svelte';

// No mock of the flag: the tests run with the API mocks off, as a build players get does.
describe('the Display section where Simple view is not offered', () => {
	it('shows nothing', async () => {
		const screen = await render(SimpleViewSetting);
		expect(screen.container.textContent?.trim()).toBe('');
		expect(page.getByRole('switch').elements()).toHaveLength(0);
	});
});
