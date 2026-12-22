import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode } from '#lib/domain/index.js';
import ChanceLink from './chance-link.svelte';

it('says what the page does, and links to it with the format', async () => {
	const code = buildCode('player', '4RWN8TQ');
	const screen = await render(ChanceLink, { code, query: '?format=singles' });
	const section = screen.getByRole('region', { name: 'Your chance in a match' });
	await expect
		.element(section)
		.toMatchTextContent("Pick who's playing to see an estimate of your team's chance to win.");
	await expect
		.element(section.getByRole('link', { name: 'Check your chance' }))
		.toHaveAttribute('href', `/players/${code}/insights/chance?format=singles`);
});
