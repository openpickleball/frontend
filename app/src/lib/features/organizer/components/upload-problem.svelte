<script lang="ts">
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { TWO_FACTOR_LINK } from '../copy.js';
	import type { UploadFormError } from '../upload-form.svelte.js';

	/** A problem of the upload that belongs to no field. `UploadForm` moves focus to it by its id. */
	let { problem }: { problem: UploadFormError } = $props();
</script>

<Alert variant="destructive" id="upload-problem" tabindex={-1} class="max-w-md outline-none">
	<CircleAlertIcon aria-hidden="true" />
	<AlertTitle>{problem.message}</AlertTitle>
	{#if problem.advice}<AlertDescription>{problem.advice}</AlertDescription>{/if}
	{#if problem.twoFactorLink}
		<AlertDescription>
			<Button variant="link" size="inline" href={resolve(ROUTES.twoFactor)}>
				{TWO_FACTOR_LINK}
			</Button>
		</AlertDescription>
	{/if}
</Alert>
