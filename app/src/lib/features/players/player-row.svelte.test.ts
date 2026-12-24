import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import PlayerRowList from './player-row-fixture.test.svelte';

describe('PlayerRow', () => {
	it('shows the rank, name, place, each rating with its meter, and a note', async () => {
		const screen = await render(PlayerRowList, {
			code: 'P-AAAA-AAA1',
			name: 'Wren Hollis',
			rank: 3,
			place: 'Zorvale, Quenmarch',
			ratings: [
				{ format: 'Singles', value: 4.1, reliabilityLevel: 'reliable' },
				{ format: 'Doubles', value: 3.9, reliabilityLevel: 'building' },
				{ format: 'Mixed doubles', value: 3.2, reliabilityLevel: 'new' }
			]
		});
		const link = screen.getByRole('link', { name: /Wren Hollis/ });
		await expect.element(link).toHaveAttribute('href', '/players/P-AAAA-AAA1');
		await expect.element(screen.getByTestId('rank')).toHaveTextContent('3');
		await expect.element(screen.getByText('Zorvale, Quenmarch')).toBeVisible();
		await expect.element(screen.getByText('Singles')).toBeVisible();
		await expect.element(screen.getByText('4.10')).toBeVisible();
		for (const name of ['Reliability: Reliable', 'Reliability: Building', 'Reliability: New']) {
			await expect.element(screen.getByRole('img', { name })).toBeVisible();
		}
		await expect.element(screen.getByText('May still change')).not.toBeInTheDocument();
		expect(screen.getByRole('img', { name: /^Reliability: / }).elements()).toHaveLength(3);
	});

	it('leaves out the rank, place and format when there are none', async () => {
		const screen = await render(PlayerRowList, {
			code: 'P-AAAA-AAA1',
			name: 'Wren Hollis',
			ratings: [{ value: 4.1, reliabilityLevel: 'reliable' }]
		});
		expect(screen.getByTestId('rank').elements()).toHaveLength(0);
		expect(screen.getByRole('img', { name: /^Reliability: / }).elements()).toHaveLength(1);
		await expect.element(screen.getByText('May still change')).not.toBeInTheDocument();
	});

	it('shows Played, Won and Lost when it has a record', async () => {
		const screen = await render(PlayerRowList, {
			code: 'P-AAAA-AAA1',
			name: 'Wren Hollis',
			record: { matchesPlayed: 8, wins: 5, losses: 3 }
		});
		await expect
			.element(screen.getByTestId('record-line'))
			.toHaveTextContent('Played 8 Won 5 Lost 3');
	});

	it('shows the note in place of a rating', async () => {
		const screen = await render(PlayerRowList, {
			code: 'P-AAAA-AAA1',
			name: 'Wren Hollis',
			note: 'No Doubles rating yet'
		});
		await expect.element(screen.getByText('No Doubles rating yet')).toBeVisible();
		await expect
			.element(screen.getByRole('link'))
			.toHaveAccessibleName(/Wren Hollis\s+No Doubles rating yet/);
	});

	it('is plain text with no link or chevron when the code is null', async () => {
		const screen = await render(PlayerRowList, {
			code: null,
			name: 'Inactive player',
			record: { matchesPlayed: 2, wins: 1, losses: 1 }
		});
		await expect.element(screen.getByText('Inactive player')).toBeVisible();
		expect(screen.getByRole('link').elements()).toHaveLength(0);
		await expect.element(screen.getByTestId('record-line')).toBeVisible();
	});

	it('links to the page it is given instead of the profile', async () => {
		const screen = await render(PlayerRowList, {
			code: 'P-AAAA-AAA1',
			name: 'Wren Hollis',
			href: '/players/P-AAAA-AAA1/compare?format=singles'
		});
		await expect
			.element(screen.getByRole('link', { name: /Wren Hollis/ }))
			.toHaveAttribute('href', '/players/P-AAAA-AAA1/compare?format=singles');
	});

	it('marks your own row with "You", read after the name', async () => {
		const screen = await render(PlayerRowList, {
			code: 'P-AAAA-AAA1',
			name: 'Tamsin Vale',
			you: true,
			ratings: [{ value: 4.1, reliabilityLevel: 'reliable' }]
		});
		await expect.element(screen.getByRole('link', { name: /^Tamsin Vale\W*You/ })).toBeVisible();
		await expect.element(screen.getByTestId('you-marker')).toBeVisible();
		expect(screen.getByTestId('you-marker').element().textContent).toContain('You');
	});

	it('has no marker on another player', async () => {
		const screen = await render(PlayerRowList, {
			code: 'P-AAAA-AAA1',
			name: 'Wren Hollis',
			ratings: [{ value: 4.1, reliabilityLevel: 'reliable' }]
		});
		expect(screen.getByTestId('you-marker').elements()).toHaveLength(0);
	});
});
