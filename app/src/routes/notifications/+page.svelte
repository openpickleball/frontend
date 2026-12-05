<script lang="ts">
	import { needsYou } from '#lib/features/matches/index.js';
	import { NotificationsPage } from '#lib/features/notifications/index.js';
</script>

<div class="pt-4">
	<NotificationsPage needsYouCount={needsYou.count} />
</div>
