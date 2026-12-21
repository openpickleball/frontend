<script module lang="ts">
	/** What the page last gave the Simple form, for the test to call. */
	export const captured: { props: Record<string, unknown> | null } = { props: null };
</script>

<script lang="ts">
	let props: Record<string, unknown> = $props();
	// svelte-ignore state_referenced_locally
	captured.props = props;
</script>

<p>Simple form</p>
