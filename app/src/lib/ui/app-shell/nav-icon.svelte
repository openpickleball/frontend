<script lang="ts">
	import BellIcon from '@lucide/svelte/icons/bell';
	import CalendarDaysIcon from '@lucide/svelte/icons/calendar-days';
	import ChartLineIcon from '@lucide/svelte/icons/chart-line';
	import CirclePlusIcon from '@lucide/svelte/icons/circle-plus';
	import HouseIcon from '@lucide/svelte/icons/house';
	import ListIcon from '@lucide/svelte/icons/list';
	import ListOrderedIcon from '@lucide/svelte/icons/list-ordered';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import UserIcon from '@lucide/svelte/icons/user';
	import UsersIcon from '@lucide/svelte/icons/users';
	import type { NavIconName } from './nav.js';

	let { name, class: className }: { name: NavIconName; class?: string } = $props();
</script>

{#if name === 'home'}
	<HouseIcon class={className} aria-hidden="true" />
{:else if name === 'notifications'}
	<BellIcon class={className} aria-hidden="true" />
{:else if name === 'record'}
	<CirclePlusIcon class={className} aria-hidden="true" />
{:else if name === 'matches'}
	<ListIcon class={className} aria-hidden="true" />
{:else if name === 'ratings'}
	<ChartLineIcon class={className} aria-hidden="true" />
{:else if name === 'rankings'}
	<ListOrderedIcon class={className} aria-hidden="true" />
{:else if name === 'players'}
	<UsersIcon class={className} aria-hidden="true" />
{:else if name === 'events'}
	<CalendarDaysIcon class={className} aria-hidden="true" />
{:else if name === 'settings'}
	<SettingsIcon class={className} aria-hidden="true" />
{:else}
	<UserIcon class={className} aria-hidden="true" />
{/if}
