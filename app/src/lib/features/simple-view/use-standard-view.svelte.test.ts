import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import { simpleView } from './simple-view.svelte.js';
import UseStandardView from './use-standard-view.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/simple-view') } }));

afterEach(() => {
	localStorage.removeItem('simple-view');
	vi.mocked(goto).mockClear();
	simpleView.chosen = false;
	simpleView.offNote = false;
});

describe('Use the standard view', () => {
	it('is a large button that turns Simple view off and opens Settings', async () => {
		simpleView.chosen = true;
		await render(UseStandardView);
		const button = page.getByRole('button', { name: 'Use the standard view', exact: true });
		await expect.element(button).toHaveClass('min-h-16');
		await button.click();
		expect(simpleView.active).toBe(false);
		expect(simpleView.offNote).toBe(true);
		expect(goto).toHaveBeenCalledExactlyOnceWith('/settings');
	});
});
