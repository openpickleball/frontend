<script lang="ts">
	import type { Snippet } from 'svelte';
	import AccountLayout from '../../account/+layout.svelte';

	let { children }: { children: Snippet } = $props();
</script>

<!-- The same centered card width as the account pages. -->
<AccountLayout {children} />
