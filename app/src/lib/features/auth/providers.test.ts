import { expect, it } from 'vitest';
import { PROVIDERS } from './providers';

// Each provider brings the form-action origins it needs. One that is not here can't show, whatever
// the backend's config says. frontend#767 adds Facebook.
it('knows Google, and the one address its sign-in is sent on to', () => {
	expect(PROVIDERS).toEqual([{ id: 'google', origins: ['https://accounts.google.com'] }]);
});
