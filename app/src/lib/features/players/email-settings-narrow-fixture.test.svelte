<script lang="ts">
	import EmailSettings from './email-settings.svelte';

	// Both emails on, from a stand-in for the backend.
	const deps = {
		fetchMyEmails: async () => ({ recorded_match_emails: true, rating_change_emails: true }),
		updateMyEmail: async () => ({ recorded_match_emails: true, rating_change_emails: true })
	};
</script>

<!-- Settings' column on a 320px phone: 320px less the 20px gutters. -->
<div data-testid="frame" class="font-body" style="width: 280px">
	<EmailSettings {deps} />
</div>
