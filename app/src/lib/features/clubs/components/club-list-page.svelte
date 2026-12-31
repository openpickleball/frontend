<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { AGREEMENTS_REQUIRED_MESSAGE, type AppErrorKind } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { failedOnHold } from '#lib/features/auth/index.js';
	import {
		DoneNotice,
		TwoFactorNeeded,
		organizerTrail,
		type ListPage
	} from '#lib/features/organizer/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { CLUB, CLUB_TWO_FACTOR_TEXT, CLUB_TWO_FACTOR_TITLE, TRY_AGAIN } from '../copy.js';
	import type { ClubProfile } from '../services.js';

	/**
	 * What the Organizers and Admins pages of a club share: the trail, the title with the club's name,
	 * and the state of the one list, from `ListPage`. `children` shows the list once it is read.
	 */
	let {
		page,
		club,
		code,
		title,
		loading,
		failed,
		notShown,
		children
	}: {
		page: ListPage<T>;
		/** Null while the clubs are not known. */
		club: ClubProfile | null;
		code: string;
		title: string;
		loading: string;
		/** What a failed read says, and what a 404 says. */
		failed: (kind: AppErrorKind) => string;
		notShown: string;
		children: Snippet<[T[]]>;
	} = $props();
</script>

<svelte:head>
	<title>{title} · OPEN Pickleball</title>
</svelte:head>

<Trail
	items={organizerTrail(
		{ label: CLUB, href: resolve(ROUTES.clubManage, { code: club?.club ?? code }) },
		{ label: title }
	)}
/>

<div class="pt-4">
	<h1 class="page-title">{title}</h1>
	<p class="mt-1 text-base wrap-anywhere text-muted">{club?.name ?? code}</p>
</div>

<div bind:this={page.content} tabindex="-1" class="flow-root outline-none">
	{#if club === null}
		<LoadingState label={loading} variant="page" />
	{:else if page.needsTwoFactor}
		<TwoFactorNeeded
			title={CLUB_TWO_FACTOR_TITLE}
			text={CLUB_TWO_FACTOR_TEXT}
			class="mt-8 max-w-md"
		/>
	{:else}
		<DoneNotice done={page.done} bind:ref={page.notice} />

		{#if page.loadFailure}
			<Alert variant="destructive" class="mt-8 max-w-md wrap-anywhere">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>
					{#if failedOnHold(page.loadFailure.kind, page.loadFailure.code)}
						{AGREEMENTS_REQUIRED_MESSAGE}
					{:else if page.loadFailure.kind === 'not_found'}
						{notShown}
					{:else}
						{failed(page.loadFailure.kind)}
					{/if}
				</AlertTitle>
			</Alert>
			<Button variant="outline" size="sm" class="mt-4" onclick={() => void page.loadAgain()}>
				{TRY_AGAIN}
			</Button>
		{/if}

		{#if page.rows !== null}
			{@render children(page.rows)}
		{:else if !page.loadFailure}
			<LoadingState label={loading} variant="page" />
		{/if}
	{/if}
</div>
