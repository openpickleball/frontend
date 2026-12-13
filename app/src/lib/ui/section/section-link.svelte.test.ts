import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import LightbulbIcon from '@lucide/svelte/icons/lightbulb';
import { Section, SectionLink } from './index.js';

const text = (words: string) => createRawSnippet(() => ({ render: () => `<span>${words}</span>` }));

describe('SectionLink', () => {
	it('is a link with one arrow', async () => {
		const screen = await render(SectionLink, { href: '/x', children: text('All changes') });
		const link = screen.getByRole('link', { name: 'All changes' });
		await expect.element(link).toHaveAttribute('href', '/x');
		expect(link.element().querySelectorAll('svg')).toHaveLength(1);
		expect(link.element().querySelector('svg')?.getAttribute('class')).toContain('arrow-right');
	});

	it('with its own icon, shows that icon before the text and the arrow after it', async () => {
		const screen = await render(SectionLink, {
			href: '/x',
			icon: LightbulbIcon,
			children: text('Insights')
		});
		const link = screen.getByRole('link', { name: 'Insights' });
		const icons = link.element().querySelectorAll('svg');
		expect(icons).toHaveLength(2);
		expect(icons[0]?.getAttribute('class')).toContain('lightbulb');
		expect(icons[1]?.getAttribute('class')).toContain('arrow-right');
	});

	it('shows in a Section header through aside', async () => {
		const screen = await render(Section, {
			title: 'Stats',
			aside: createRawSnippet(() => ({ render: () => '<a href="/p">Partner stats</a>' }))
		});
		const region = screen.getByRole('region', { name: 'Stats' });
		await expect.element(region.getByRole('link', { name: 'Partner stats' })).toBeVisible();
	});

	it('keeps the aside at the end of the title row and can put the tag under the title row', async () => {
		const screen = await render(Section, {
			title: 'Stats',
			tagBelow: true,
			aside: createRawSnippet(() => ({ render: () => '<a href="/p">Partner stats</a>' })),
			tag: createRawSnippet(() => ({ render: () => '<span>Demo tag</span>' }))
		});
		const region = screen.getByRole('region', { name: 'Stats' });
		const link = region.getByRole('link', { name: 'Partner stats' }).element();
		expect(link.parentElement?.parentElement?.className).toContain('justify-between');
		const tag = region.getByText('Demo tag').element();
		const title = region.getByRole('heading', { name: 'Stats' }).element();
		expect(tag.getBoundingClientRect().top).toBeGreaterThan(title.getBoundingClientRect().bottom);
	});
});
