<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { AGREEMENTS_REQUIRED_MESSAGE, failureAdvice, type AppErrorKind } from '#lib/api/index.js';
	import { failedOnHold } from '#lib/features/auth/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';

	/** The player's own code could not be read, so nothing on the page can load yet. */
	let {
		kind,
		code = null,
		onretry
	}: { kind: AppErrorKind | null; code?: string | null; onretry: () => void } = $props();
</script>

<div class="mt-8">
	<Alert variant="destructive">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>We can't load your account.</AlertTitle>
		<AlertDescription>
			{failedOnHold(kind, code) ? AGREEMENTS_REQUIRED_MESSAGE : failureAdvice(kind)}
		</AlertDescription>
		<AlertAction>
			<Button variant="outline" size="sm" onclick={onretry}>Try again</Button>
		</AlertAction>
	</Alert>
</div>
