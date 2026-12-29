<script lang="ts">
	import InfoIcon from '@lucide/svelte/icons/info';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { CLUB_TAKEN_DOWN } from '../copy.js';

	/** Tells an admin that OPEN took the club's page down. Nobody else gets the club at all. */
</script>

<Alert class="mt-4" data-testid="club-taken-down">
	<InfoIcon aria-hidden="true" />
	<AlertTitle>{CLUB_TAKEN_DOWN}</AlertTitle>
</Alert>
