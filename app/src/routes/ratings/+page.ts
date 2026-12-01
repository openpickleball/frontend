import { FORMAT_PARAM } from '#lib/features/players/index.js';
import type { PageLoad } from './$types';

// The format picked in the address (frontend#408). The page checks it.
export const load: PageLoad = ({ url }) => ({ format: url.searchParams.get(FORMAT_PARAM) });
