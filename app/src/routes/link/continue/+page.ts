import { authorizeNext } from '#lib/features/auth/index.js';
import type { PageLoad } from './$types';

// Only the backend's authorize address on this site, never another `next`.
export const load: PageLoad = ({ url }) => ({
	authorize: authorizeNext(url.searchParams.get('next'))
});
