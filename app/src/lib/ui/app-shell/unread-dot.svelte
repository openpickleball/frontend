<script lang="ts">
	/**
	 * Shows that a notification is unread, on the top bar's bell and the side nav's
	 * Notifications. A dot, never a number: the only count in the nav is Home's "Needs you", and
	 * a confirmation request is in both. Drawn for the eye only: the link's name says "unread"
	 * (`notificationsName`).
	 */
	let { class: className }: { class?: string } = $props();
</script>

<span
	class={['size-2.5 rounded-full bg-secondary', className]}
	aria-hidden="true"
	data-testid="unread-dot"
></span>
