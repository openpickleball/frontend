/** For tests only. The approved pilot words, written out in full, and what a section's label says. */
import { expect } from 'vitest';
import { page, userEvent } from 'vitest/browser';

/** The explanation beside the signed-in player's own ratings. */
export const PILOT_OWN =
	'Your pilot rating is calculated from your match results. It is for testing, and it may change as we refine the system. Every match that counts helps build and improve OPEN.';
/** The explanation everywhere else. */
export const PILOT_ANY =
	'Pilot ratings are calculated from match results. They are for testing, and they may change as we refine the system. Every match that counts helps build and improve OPEN.';

/**
 * Checks that the section with this title has exactly one label, or the whole page with none, and
 * gives what its popover says.
 */
export async function labelSays(section: string | null, label = 'Pilot rating'): Promise<string> {
	const scope = section ? page.getByRole('region', { name: section, exact: true }) : page;
	const name = `${label}, what this means`;
	const badge = scope.getByRole('button', { name, exact: true });
	await expect.element(badge).toHaveTextContent(label);
	expect(scope.getByRole('button', { name: /what this means$/ }).elements()).toHaveLength(1);
	await badge.click();
	const popover = page.getByRole('dialog', { name, exact: true });
	await expect.element(popover).toBeVisible();
	const text = popover.element().textContent!.trim();
	await userEvent.keyboard('{Escape}');
	await expect.element(popover).not.toBeInTheDocument();
	expect(document.body.textContent).not.toMatch(/demonstration/i);
	return text;
}
