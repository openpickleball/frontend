<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Trail, type TrailItem } from '#lib/ui/breadcrumb/index.js';

	/** A settings page: a breadcrumb trail (Settings, any page between, then the page), the title, then the children. */
	let {
		title,
		parents = [],
		children
	}: {
		/** The page title (the `h1`). */
		title: string;
		/** The pages between Settings and this one in the trail. Most have none. */
		parents?: readonly TrailItem[];
		/** The page content. Each block brings its own space above. */
		children?: Snippet;
	} = $props();
</script>

<Trail
	items={[{ label: 'Settings', href: resolve(ROUTES.settings) }, ...parents, { label: title }]}
/>

<div>
	<div class="pt-4">
		<!-- Focusable from script, so focus can land here when its target goes away. -->
		<h1 tabindex="-1" class="page-title outline-none">{title}</h1>
	</div>

	{@render children?.()}
</div>
