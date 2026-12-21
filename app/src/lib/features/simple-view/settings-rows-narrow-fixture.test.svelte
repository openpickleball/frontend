<script lang="ts">
	import {
		DevicePush,
		DevicePushSetting,
		type DevicePushStatus
	} from '#lib/features/notifications/index.js';
	import SimpleViewSetting from './simple-view-setting.svelte';

	let { status = 'off' }: { status?: DevicePushStatus } = $props();

	// A stand-in for the browser and the backend: the row only needs a status to draw.
	const push = new DevicePush(
		{
			supported: () => true,
			ios: () => false,
			standalone: () => false,
			permission: () => 'default',
			requestPermission: async () => 'default',
			pushManager: async () => null
		},
		{
			config: async () => ({ enabled: true, publicKey: null }),
			register: async () => {},
			remove: async () => {}
		}
	);
	// svelte-ignore state_referenced_locally
	push.status = status;
</script>

<!-- Settings' column on a 320px phone in the Simple layout: 320px less the 20px gutters. -->
<div data-testid="frame" class="font-body" style="width: 280px">
	<SimpleViewSetting />
	<DevicePushSetting {push} />
</div>
