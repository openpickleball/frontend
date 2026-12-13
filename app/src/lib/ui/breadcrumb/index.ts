// shadcn-svelte's Breadcrumb, trimmed to the parts the trail uses and restyled to our tokens.
import Item from './breadcrumb-item.svelte';
import List from './breadcrumb-list.svelte';
import Page from './breadcrumb-page.svelte';
import Root from './breadcrumb.svelte';

export {
	Root,
	Item,
	List,
	Page,
	//
	Root as Breadcrumb,
	Item as BreadcrumbItem,
	List as BreadcrumbList,
	Page as BreadcrumbPage
};
export { default as Trail } from './trail.svelte';
export type { TrailItem } from './trail.js';
