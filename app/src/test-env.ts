import { vi } from 'vitest';
import { DEFAULT_STATUS_URL } from './env.js';

// Every test gets the `$app/env/public` values of a build players get: the API mocks off and the
// default status page. Without this, a browser test page has none (the module reads SvelteKit's
// dev globals), and a node test takes the developer's own app/.env or shell. A test that needs
// other values mocks the module itself.
vi.mock('$app/env/public', () => ({
	PUBLIC_API_MOCK: 'off',
	PUBLIC_STATUS_URL: DEFAULT_STATUS_URL
}));
