import '../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Host from './tall-content-host.svelte';

const parts = [
	['dialog', 'dialog'],
	['alert-dialog', 'alertdialog'],
	['sheet', 'dialog']
] as const;

describe.each(parts)('a tall %s', (part, role) => {
	const content = () => page.getByRole(role, { name: 'Made-up title' });

	it('stays on the screen and scrolls', async () => {
		await render(Host, { part });
		await expect.element(content()).toBeVisible();
		const element = content().element();
		const box = element.getBoundingClientRect();
		expect(box.top).toBeGreaterThanOrEqual(0);
		expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
		expect(element.scrollHeight).toBeGreaterThan(element.clientHeight);
		expect(getComputedStyle(element).overflowY).toBe('auto');
	});

	it('keeps a maximum height of its own', async () => {
		await render(Host, { part, class: 'max-h-64' });
		await expect.element(content()).toBeVisible();
		expect(content().element().getBoundingClientRect().height).toBe(256);
	});
});
