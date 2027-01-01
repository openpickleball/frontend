<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import BellIcon from '@lucide/svelte/icons/bell';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import { toast } from 'svelte-sonner';
	import { AGREEMENTS_REQUIRED_MESSAGE, failureAdvice, type AppErrorKind } from '#lib/api/index.js';
	import { failedOnHold } from '#lib/features/auth/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Empty,
		EmptyDescription,
		EmptyHeader,
		EmptyMedia,
		EmptyTitle
	} from '#lib/ui/empty/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import {
		notifications as appNotifications,
		type NotificationsView
	} from '../notifications.svelte.js';
	import { notificationCopy, notificationTarget, rowName, whenLabel } from '../wording.js';
	import NeedsYouRow from './needs-you-row.svelte';

	/**
	 * The Notifications page: the newest first, each opening its match or "Copy of your data" and
	 * marked read on the way, with "Mark all as read". The number of unread ones is here only: the
	 * nav shows a dot.
	 */
	let {
		view = appNotifications,
		needsYouCount = 0,
		needsYouHref
	}: { view?: NotificationsView; needsYouCount?: number; needsYouHref?: string } = $props();

	onMount(() => void view.load());

	// The times are worked out each time the list is read. A page left open keeps them until then.
	const now = $derived.by(() => {
		void view.items;
		return new Date();
	});

	let heading = $state<HTMLHeadingElement | null>(null);
	let list = $state<HTMLUListElement | null>(null);
	let olderProblem = $state<HTMLDivElement | null>(null);

	// The buttons here go away after a press. Each handler then moves focus to something that
	// stays, but only if focus fell to the page: a player who moved on keeps their place.
	const focusLost = () => !document.activeElement || document.activeElement === document.body;

	async function markAll() {
		// The button stays focusable while busy, so it can still be pressed.
		if (view.markingAll) return;
		if (!(await view.markAllRead())) {
			const kind = view.markAllErrorKind;
			toast("Your notifications weren't marked read.", {
				description: failedOnHold(kind) ? AGREEMENTS_REQUIRED_MESSAGE : failureAdvice(kind)
			});
			return;
		}
		await tick();
		// Not the unread line: a screen reader would say "All read" twice.
		if (focusLost()) list?.focus({ preventScroll: true });
	}

	async function retry() {
		await view.load();
		await tick();
		if (focusLost()) (list ?? heading)?.focus({ preventScroll: true });
	}

	// Focus moves to the first row the older page added, or to Try again when it didn't load.
	async function showOlder() {
		if (view.loadingMore) return;
		const shown = view.items.length;
		await view.loadMore();
		await tick();
		if (!focusLost()) return;
		const added = list?.querySelectorAll('a')[shown];
		(added ?? olderProblem?.querySelector('button') ?? list)?.focus({ preventScroll: true });
	}

	const unreadLabel = $derived(view.unreadCount === 0 ? 'All read' : `${view.unreadCount} unread`);
</script>

<svelte:head>
	<title>Notifications · OPEN Pickleball</title>
</svelte:head>

<h1 bind:this={heading} tabindex="-1" class="page-title outline-none">Notifications</h1>

<NeedsYouRow count={needsYouCount} href={needsYouHref} />

{#snippet loadError(kind: AppErrorKind | null, what: string, retry: () => void)}
	{#if kind === 'network'}
		<Alert>
			<WifiOffIcon aria-hidden="true" />
			<AlertTitle>You're offline.</AlertTitle>
			<AlertDescription>{what} need a connection. Check it, then try again.</AlertDescription>
			<AlertAction>
				<Button variant="outline" size="sm" onclick={retry}>Try again</Button>
			</AlertAction>
		</Alert>
	{:else if kind === 'unauthenticated'}
		<Alert variant="destructive">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>You're not signed in.</AlertTitle>
			<AlertDescription>
				<Button variant="link" size="inline" href={resolve(ROUTES.login)}>Sign in</Button> to see your
				notifications.
			</AlertDescription>
		</Alert>
	{:else}
		<Alert variant="destructive">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{what} didn't load.</AlertTitle>
			<AlertDescription>
				{failedOnHold(kind)
					? AGREEMENTS_REQUIRED_MESSAGE
					: kind === 'throttled'
						? 'Too many requests in a short time. Wait a minute, then try again.'
						: 'Something went wrong on our side. Wait a moment, then try again.'}
			</AlertDescription>
			<AlertAction>
				<Button variant="outline" size="sm" onclick={retry}>Try again</Button>
			</AlertAction>
		</Alert>
	{/if}
{/snippet}

{#if view.status === 'error'}
	<div class="mt-8">
		{@render loadError(view.errorKind, 'Your notifications', retry)}
	</div>
{:else if view.status === 'loading'}
	<LoadingState label="Loading your notifications…" variant="list" class="mt-8" />
{:else if view.count === 0}
	<section class="mt-8 border-t border-line pt-8" aria-labelledby="empty-title">
		<Empty>
			<EmptyHeader>
				<EmptyMedia variant="icon"><BellIcon aria-hidden="true" /></EmptyMedia>
				<EmptyTitle id="empty-title">No notifications</EmptyTitle>
				<EmptyDescription>
					<p>
						When a match needs you, is disputed or put on hold, or your data export is ready, you'll
						see it here.
					</p>
				</EmptyDescription>
			</EmptyHeader>
		</Empty>
	</section>
{:else}
	<!-- min-h-8 is the button's height, so the line doesn't move when the button goes. -->
	<div
		class="mt-8 flex min-h-8 flex-wrap items-center justify-between gap-x-3 border-t border-line pt-4"
	>
		<p class="text-base text-muted" data-testid="unread-count" aria-live="polite">
			{unreadLabel}
		</p>
		{#if view.unreadCount > 0}
			<Button
				variant="link"
				size="sm"
				class="whitespace-normal"
				onclick={markAll}
				aria-disabled={view.markingAll}
			>
				Mark all as read
			</Button>
		{/if}
	</div>
	<ul
		bind:this={list}
		tabindex="-1"
		class="mt-4 grid border-b border-line outline-none"
		aria-label="Notifications"
	>
		{#each view.items as notification (notification.handle)}
			{const copy = $derived(notificationCopy(notification.kind))}
			{const unread = $derived(notification.readAt === null)}
			{const target = $derived(notificationTarget(notification))}
			<!-- min-w-0: a grid item would otherwise keep its longest word as its smallest width. -->
			<li class="min-w-0 border-line not-first:border-t">
				<a
					href={target.route === '/matches/[code]'
						? resolve(target.route, { code: target.code })
						: resolve(target.route)}
					onclick={() => void view.markRead(notification.handle)}
					class="group -mx-2 flex items-start gap-3 rounded-lg px-2 py-4 hover:bg-surface active:bg-surface"
					data-testid="notification-row"
					data-unread={unread}
				>
					<!-- The link's name is this sentence. The drawn row below repeats it for the eye. -->
					<span class="sr-only">{rowName(notification, now)}</span>
					<span
						class={['mt-2 size-2 flex-none rounded-full', unread && 'bg-secondary']}
						aria-hidden="true"
					></span>
					<div class="min-w-0 flex-1 wrap-anywhere" aria-hidden="true">
						<div class="flex flex-wrap items-start justify-between gap-x-4">
							<p
								class={[
									'min-w-0 wrap-break-word',
									unread ? 'font-semibold text-secondary' : 'text-muted'
								]}
							>
								{copy.title}
							</p>
							<time class="flex-none text-sm text-faint" datetime={notification.createdAt}>
								{whenLabel(notification.createdAt, now)}
							</time>
						</div>
						<p class="mt-1 text-sm text-muted">{copy.text}</p>
					</div>
					<ChevronRight
						class="size-4 flex-none self-center text-faint group-hover:text-secondary motion-safe:transition motion-safe:group-hover:translate-x-0.5"
						aria-hidden="true"
					/>
				</a>
			</li>
		{/each}
	</ul>
	{#if view.moreErrorKind}
		<div bind:this={olderProblem} class="mt-4">
			{@render loadError(view.moreErrorKind, 'Older notifications', showOlder)}
		</div>
	{:else if view.hasMore}
		<div class="mt-4 flex justify-center">
			<Button variant="outline" size="sm" onclick={showOlder} aria-disabled={view.loadingMore}>
				Show older
			</Button>
		</div>
	{/if}
{/if}
