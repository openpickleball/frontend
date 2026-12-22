<script lang="ts">
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { ProviderCallback } from '#lib/features/auth/index.js';
</script>

<ProviderCallback search={browser ? page.url.searchParams : new URLSearchParams()} />
