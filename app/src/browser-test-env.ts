import { vi } from 'vitest';
import { DEFAULT_STATUS_URL } from './env.js';

// `$app/env/public` reads SvelteKit's dev globals, which a browser test page does not have. Every
// component test gets the values of a build players get: the API mocks off and the default status
// page. A test that needs other values mocks the module itself.
vi.mock('$app/env/public', () => ({
	PUBLIC_API_MOCK: 'off',
	PUBLIC_STATUS_URL: DEFAULT_STATUS_URL
}));
