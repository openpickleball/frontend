<script lang="ts">
	import { onMount } from 'svelte';
	import { matchesAddress, needsYou } from '#lib/features/matches/index.js';
	import { NotificationsPage } from '#lib/features/notifications/index.js';
	import { myCode } from '#lib/features/players/index.js';

	// The layout's first read is the one for a page that opens with the app.
	onMount(() => void needsYou.readAgain());
</script>

<div class="pt-4">
	<NotificationsPage
		needsYouCount={needsYou.count}
		needsYouHref={matchesAddress(myCode.code, '?show=needs-you')}
	/>
</div>
