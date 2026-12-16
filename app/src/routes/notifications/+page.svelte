<script lang="ts">
	import { matchesAddress, needsYou } from '#lib/features/matches/index.js';
	import { NotificationsPage } from '#lib/features/notifications/index.js';
	import { myCode } from '#lib/features/players/index.js';
</script>

<div class="pt-4">
	<NotificationsPage
		needsYouCount={needsYou.count}
		needsYouHref={matchesAddress(myCode.code, '?show=needs-you')}
	/>
</div>
