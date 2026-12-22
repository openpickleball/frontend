<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import type { Late } from './late.svelte.js';

	/** Shown where a part of the page belongs when its code didn't load. */
	let {
		late,
		title,
		text = 'Check your connection, then try again.',
		class: className
	}: {
		late: Late<unknown>;
		/** What didn't load, and why it matters. */
		title: string;
		text?: string;
		class?: string;
	} = $props();
</script>

<Alert variant="destructive" class={className}>
	<CircleAlertIcon aria-hidden="true" />
	<AlertTitle>{title}</AlertTitle>
	<AlertDescription>{text}</AlertDescription>
	<AlertAction>
		<Button variant="outline" size="sm" onclick={() => void late.retry()}>Try again</Button>
	</AlertAction>
</Alert>
