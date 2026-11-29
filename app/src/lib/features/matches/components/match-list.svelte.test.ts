import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Match } from '#lib/domain/index.js';
import { TAMSIN, sampleMatch } from '../testing.js';
import MatchList from './match-list.svelte';

// Made-up players, from the feature's test helpers.
const MATCHES = [sampleMatch({ status: 'confirmed' })];

describe('MatchList', () => {
	it('draws MatchRow for the signed-in player by default', async () => {
		await render(MatchList, { matches: MATCHES, you: TAMSIN, label: 'Your matches' });
		const list = page.getByRole('list', { name: 'Your matches' });
		await expect.element(list.getByTestId('match-row')).toBeVisible();
	});

	it('draws each row with the row snippet when given one', async () => {
		const row = createRawSnippet((match: () => Match) => ({
			render: () => `<p data-testid="custom-row">${match().code}</p>`
		}));
		await render(MatchList, { matches: MATCHES, row, label: 'Matches of Oren Quill' });
		const list = page.getByRole('list', { name: 'Matches of Oren Quill' });
		await expect.element(list.getByTestId('custom-row')).toHaveTextContent(MATCHES[0].code);
		await expect.element(page.getByTestId('match-row')).not.toBeInTheDocument();
	});
});
