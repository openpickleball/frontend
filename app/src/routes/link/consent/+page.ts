import { linkHandle } from '#lib/features/linking/index.js';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ url }) => ({
	request: linkHandle(url.searchParams.get('request'))
});
