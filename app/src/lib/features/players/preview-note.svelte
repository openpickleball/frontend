<script lang="ts">
	import InfoIcon from '@lucide/svelte/icons/info';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';

	/** Says that the page is your own profile as other players see it, with the ways out. */
	let {
		compare = false
	}: {
		/** Say that other players see "Compare with you" here, which you don't. For the profile. */
		compare?: boolean;
	} = $props();
</script>

<Alert data-testid="own-profile-note">
	<InfoIcon aria-hidden="true" />
	<AlertTitle>This is your profile as other players see it.</AlertTitle>
	<AlertDescription>
		Go to <a href={resolve(ROUTES.home)} class="text-secondary underline">Home</a>, or change what
		others see in
		<a href={resolve(ROUTES.profilePrivacy)} class="text-secondary underline">
			Profile visibility
		</a>.
		{#if compare}
			Other players also see Compare with you, which shows them their own record against you.
		{/if}
	</AlertDescription>
</Alert>
