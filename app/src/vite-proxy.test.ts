import { describe, expect, it } from 'vitest';
import config from '../vite.config';

const { server } = config({ command: 'serve', mode: 'development' });

describe('the dev server', () => {
	it.each(['/api', '/_allauth', '/oauth/'])('sends %s to the local backend', (path) => {
		// Host must match Origin, so the session cookie and CSRF work.
		expect(server?.proxy?.[path]).toEqual({
			target: 'http://127.0.0.1:8000',
			changeOrigin: false
		});
	});
});
