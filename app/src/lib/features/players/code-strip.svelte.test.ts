import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import CodeStrip from './code-strip.svelte';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles

// No Toaster is mounted here, so the toast call is what is checked.
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;

type Fakes = { share?: unknown; writeText?: (text: string) => Promise<void> };

/** Put fakes on the real navigator. Stubbing the whole object breaks its methods. */
function fakeNavigator({ share, writeText }: Fakes) {
	Object.defineProperty(navigator, 'share', { value: share, configurable: true });
	Object.defineProperty(navigator, 'clipboard', {
		value: { writeText: writeText ?? (async () => {}) },
		configurable: true
	});
}

describe('CodeStrip', () => {
	afterEach(() => {
		vi.mocked(toast).mockClear();
		// Dropping the own property uncovers the browser's own again.
		Reflect.deleteProperty(navigator, 'share');
		Reflect.deleteProperty(navigator, 'clipboard');
	});

	it('shows the code and copies it', async () => {
		const writeText = vi.fn(async () => {});
		fakeNavigator({ writeText });
		const screen = await render(CodeStrip, { code: CODE });
		await expect.element(screen.getByTestId('my-code')).toHaveTextContent(CODE);
		await screen.getByRole('button', { name: 'Copy code' }).click();
		expect(writeText).toHaveBeenCalledWith(CODE);
		expect(toast).toHaveBeenCalledWith('Code copied');
	});

	it('puts the Copy icon on Copy code', async () => {
		fakeNavigator({});
		const screen = await render(CodeStrip, { code: CODE });
		const button = screen.getByRole('button', { name: 'Copy code' }).element();
		expect(button.querySelector('svg.lucide-copy')).not.toBeNull();
	});

	it('offers no Share, only Copy code', async () => {
		fakeNavigator({ share: vi.fn(async () => {}) });
		const screen = await render(CodeStrip, { code: CODE });
		await expect.element(screen.getByRole('button', { name: 'Copy code' })).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Share' })).not.toBeInTheDocument();
	});

	it('says so when copying fails', async () => {
		fakeNavigator({ writeText: async () => Promise.reject(new Error('denied')) });
		const screen = await render(CodeStrip, { code: CODE });
		await screen.getByRole('button', { name: 'Copy code' }).click();
		expect(toast).toHaveBeenCalledWith(expect.stringMatching(/Couldn't copy/));
	});

	it('fits the code and Copy on one row, close under the header, at 280px', async () => {
		fakeNavigator({});
		// A 320px phone less the 20px gutter on each side.
		const container = document.createElement('div');
		container.style.width = '280px';
		document.body.appendChild(container);
		try {
			const screen = await render(CodeStrip, { target: container, props: { code: CODE } });
			const button = screen.getByRole('button', { name: 'Copy code' }).element();
			// The strip is the row that holds Copy.
			const strip = button.parentElement as HTMLElement;
			expect(container.contains(strip)).toBe(true);
			const style = getComputedStyle(strip);
			expect(strip.getBoundingClientRect().height).toBeLessThanOrEqual(44);
			expect(style.marginTop).toBe('16px');
			expect(style.borderTopWidth).toBe('0px');
			const codeRect = screen.getByTestId('my-code').element().getBoundingClientRect();
			expect(button.getBoundingClientRect().top).toBeLessThan(codeRect.bottom);
		} finally {
			container.remove();
		}
	});

	it('captions the code "OPEN code", with no helper text', async () => {
		fakeNavigator({});
		const screen = await render(CodeStrip, { code: CODE });
		await expect.element(screen.getByText('OPEN code', { exact: true })).toBeVisible();
		await expect.element(screen.getByText('Your OPEN code')).not.toBeInTheDocument();
	});

	it('makes Copy code a 44px icon button with no visible text', async () => {
		fakeNavigator({});
		const screen = await render(CodeStrip, { code: CODE });
		const button = screen.getByRole('button', { name: 'Copy code' }).element();
		expect(button.getAttribute('aria-label')).toBe('Copy code');
		expect(button.getAttribute('title')).toBe('Copy code');
		expect(button.textContent?.trim()).toBe('');
		expect(button.classList.contains('size-11')).toBe(true);
	});
});
