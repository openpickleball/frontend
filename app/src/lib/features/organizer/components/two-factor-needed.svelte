<script lang="ts">
	import { resolve } from '$app/paths';
	import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { TWO_FACTOR_LINK } from '../copy.js';

	/** The alert that says a page needs two-factor sign-in, with the link to set it up. */
	let { title, text, class: className }: { title: string; text: string; class?: string } = $props();
</script>

<Alert class={className}>
	<ShieldAlertIcon aria-hidden="true" />
	<AlertTitle>{title}</AlertTitle>
	<AlertDescription>
		{text}
		<Button variant="link" size="inline" href={resolve(ROUTES.twoFactor)}>
			{TWO_FACTOR_LINK}
		</Button>
	</AlertDescription>
</Alert>
