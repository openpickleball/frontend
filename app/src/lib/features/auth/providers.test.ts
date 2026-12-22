import { expect, it } from 'vitest';
import { PROVIDERS } from './providers';

// frontend#766 and frontend#767 each add one entry, with the form-action origins it needs. Until
// then no provider can show, whatever the backend's config says.
it('knows no provider yet', () => {
	expect(PROVIDERS).toEqual([]);
});
