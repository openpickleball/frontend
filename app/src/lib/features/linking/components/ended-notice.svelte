<script lang="ts">
	import InfoIcon from '@lucide/svelte/icons/info';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
</script>

<!-- Nothing here can be answered any more. Only the platform can start again. -->
<Alert>
	<InfoIcon aria-hidden="true" />
	<AlertTitle>This request has ended.</AlertTitle>
	<AlertDescription>Go back to the app you came from and start again.</AlertDescription>
</Alert>
