<script lang="ts">
	/**
	 * Shows that a notification is unread, on the bell, when nothing needs the player.
	 * A dot, never a number: the only count in the nav is "Needs you", and a confirmation request
	 * is in both. Drawn for the eye only: the bell's name says "unread" (`bellName`).
	 */
	let { class: className }: { class?: string } = $props();
</script>

<!-- eslint-disable local/no-arbitrary-tailwind-values -- system colors for high contrast mode (frontend#1051); Tailwind has no classes for them -->
<span
	class={['size-2.5 rounded-full bg-secondary forced-colors:bg-[CanvasText]', className]}
	aria-hidden="true"
	data-testid="unread-dot"
></span>
<!-- eslint-enable local/no-arbitrary-tailwind-values -->
