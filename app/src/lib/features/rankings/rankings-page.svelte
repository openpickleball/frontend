<script lang="ts">
	import { tick, untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import InfoIcon from '@lucide/svelte/icons/info';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import { resolve } from '$app/paths';
	import { AGREEMENTS_REQUIRED_MESSAGE, isAppError, type AppErrorKind } from '#lib/api/index.js';
	import { failedOnHold } from '#lib/features/auth/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		FORMAT_LABELS,
		PlayerRow,
		formatReliability,
		myCode,
		ownPlace,
		type OwnPlace
	} from '#lib/features/players/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { ItemGroup } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { NativeSelect, NativeSelectOption } from '#lib/ui/native-select/index.js';
	import { Popover, PopoverContent, PopoverTrigger } from '#lib/ui/popover/index.js';
	import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';
	import { Section } from '#lib/ui/section/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import {
		areaControl,
		areaFor,
		areaName,
		usableArea,
		type AreaChoice,
		type AreaControl
	} from './area.js';
	import { RankingFeed } from './ranking-feed.svelte.js';
	import { RANKING_DEPTH, type RankingFormat } from './rankings.js';

	/** The place `myCode` holds, or null before it has the player. */
	const knownPlace = (): OwnPlace | null =>
		myCode.status === 'ready' ? { region: myCode.region, city: myCode.city } : null;

	/**
	 * The Rankings page: Singles or Doubles, everywhere or in the player's own region or city,
	 * best first, as the backend sends it. The app ranks, sorts, filters and dedupes nothing, and
	 * never finds the viewer's place in the list. Every figure is a demonstration figure and the
	 * page says so.
	 */
	let {
		format: initialFormat = 'doubles',
		area: initialArea = 'everywhere',
		feed = new RankingFeed(),
		readPlace = () => ownPlace(knownPlace()),
		heading = true,
		onpick
	}: {
		/** The format to open on, from the address. */
		format?: RankingFormat;
		/** The area to open on, from the address. One the player's place does not allow reads as everywhere. */
		area?: AreaChoice;
		/** The list. For tests: the page reads the real one. */
		feed?: RankingFeed;
		/** The player's own region and city. For tests: the page reads the real ones. */
		readPlace?: () => Promise<OwnPlace>;
		/** False when a page around this one has the h1, such as Players. */
		heading?: boolean;
		/** Called with each pick, so the route can keep it in the address. */
		onpick?: (format: RankingFormat, area: AreaChoice) => void;
	} = $props();

	const uid = $props.id();
	const FORMATS = [
		{ value: 'singles', label: FORMAT_LABELS.singles },
		{ value: 'doubles', label: FORMAT_LABELS.doubles }
	];

	// The pick follows the prop, which follows the address, and a pick on the page overrides it
	// until the address catches up.
	let format = $derived<RankingFormat>(initialFormat);
	let choice = $derived<AreaChoice>(initialArea);
	let section = $state<HTMLElement | null>(null);

	// The player's own place, read again when `myCode` changes it (a save on Profile details) and
	// on Try again after a failed read. Null until it is known, and the list waits for it, so an
	// area in the address is never read as everywhere just because the place is not in yet. A
	// failed read is the page's load error, never "no place", so the address keeps its area.
	let place = $state.raw<OwnPlace | null>(null);
	let placeError = $state<AppErrorKind | null>(null);
	let placeRun = $state(0);
	$effect(() => {
		void placeRun;
		let live = true;
		readPlace().then(
			(read) => {
				if (!live) return;
				placeError = null;
				if (place?.region === read.region && place?.city === read.city) return;
				place = { region: read.region, city: read.city };
			},
			(error: unknown) => {
				if (live && place === null) placeError = isAppError(error) ? error.kind : 'server';
			}
		);
		return () => {
			live = false;
		};
	});
	/** Why the page cannot show a list: the place read, else the list's first page. */
	const errorKind = $derived<AppErrorKind | null>(
		placeError ?? (feed.status === 'error' ? feed.errorKind : null)
	);

	const NO_PICKER: AreaControl = { kind: 'none' };
	const control = $derived(place ? areaControl(place) : NO_PICKER);
	// The choice the player's place allows: an address choice it does not allow reads as everywhere.
	const chosen = $derived<AreaChoice>(place ? usableArea(choice, place) : 'everywhere');

	// Each pick loads its first page. A newer pick wins, and leaving the page drops what is out.
	$effect(() => {
		const picked = format;
		const area = chosen;
		const known = place;
		if (known === null) return;
		untrack(() => {
			onpick?.(picked, area);
			void feed.load(picked, areaFor(area, known));
		});
		return () => feed.cancel();
	});

	// The list's format once it has loaded; before that (such as while the place cannot be read),
	// the format picked.
	const label = $derived(FORMAT_LABELS[feed.status === 'idle' ? format : feed.format]);
	const where = $derived(areaName(feed.area));
	const title = $derived(`${label} rankings · ${where ?? 'Everywhere'}`);
	const busy = $derived(feed.moreStatus === 'loading');
	const rowId = (index: number) => `${uid}-row-${index}`;

	// Try again is gone while the page loads again, so put focus on the section once it settles.
	// After a failed place read, it reads the place again, and the list follows once it is in.
	async function retry() {
		if (placeError !== null) {
			placeError = null;
			placeRun++;
			await tick();
			section?.focus();
			return;
		}
		if (!(await feed.retry())) return;
		await tick();
		section?.focus();
	}

	// The way back from an area too small to rank. Its button goes away, so focus the section.
	async function everywhere() {
		choice = 'everywhere';
		await tick();
		section?.focus();
	}

	// Focus moves to the first new row, so a keyboard or screen reader player reads on from there.
	async function more() {
		const first = await feed.more();
		// A newer pick dropped the answer: focus is wherever the player put it since.
		if (first === 'dropped') return;
		await tick();
		if (first !== null) {
			document.getElementById(rowId(first))?.focus();
		} else if (!feed.hasMore && feed.moreStatus === 'idle' && feed.status === 'ready') {
			// The list ended between two reads and the button is gone: keep focus in the section.
			section?.focus();
		}
	}
</script>

{#snippet retryAction()}
	<AlertAction>
		<Button variant="outline" size="sm" onclick={retry}>Try again</Button>
	</AlertAction>
{/snippet}

{#if heading}
	<div class="pt-4">
		<!-- Takes focus when what had it goes away. -->
		<h1 tabindex="-1" class="page-title outline-none">Rankings</h1>
	</div>
{/if}

<Section {title} bind:ref={section} tabindex={-1} class="outline-none" data-testid="rankings">
	{#snippet aside()}
		<Popover>
			<PopoverTrigger>
				{#snippet child({ props })}
					<Button {...props} variant="outline" size="sm">
						<SlidersHorizontalIcon aria-hidden="true" />
						Filter
					</Button>
				{/snippet}
			</PopoverTrigger>
			<!-- w-80 is the most it takes; max-w-[calc(100vw-2rem)] (calc, so allowed) keeps it inside the
			     phone gutter on a 320px screen. -->
			<PopoverContent
				role="dialog"
				aria-label="Filter rankings"
				align="end"
				class="w-80 max-w-[calc(100vw-2rem)]"
			>
				<div class="grid gap-4">
					<div>
						<Segmented
							name="{uid}-format"
							label="Format"
							options={FORMATS}
							bind:value={() => format, (value) => (format = value as RankingFormat)}
						/>
					</div>

					<!-- The player's own region and city, as a select: a segmented control does not fit the
					     popover on a 320px phone. None without a region. -->
					{#if control.kind !== 'none'}
						<div class="grid gap-2" data-testid="area-picker">
							<!-- Styled as the Format legend above it, so the two pickers read as a pair. -->
							<label for="{uid}-area" class="text-base font-semibold text-secondary">Area</label>
							<NativeSelect
								id="{uid}-area"
								bind:value={() => chosen, (value) => (choice = value as AreaChoice)}
							>
								{#each control.options as option (option.value)}
									<NativeSelectOption value={option.value}>{option.label}</NativeSelectOption>
								{/each}
							</NativeSelect>
						</div>
					{/if}
				</div>
			</PopoverContent>
		</Popover>
	{/snippet}
	{#if errorKind !== null}
		{#if errorKind === 'network'}
			<Alert>
				<WifiOffIcon aria-hidden="true" />
				<AlertTitle>You're offline.</AlertTitle>
				<AlertDescription>Rankings need a connection. Check it, then try again.</AlertDescription>
				{@render retryAction()}
			</Alert>
		{:else if errorKind === 'unauthenticated'}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>You're not signed in.</AlertTitle>
				<AlertDescription>
					<Button variant="link" size="inline" href={resolve(ROUTES.login)}>Sign in</Button> to see rankings.
				</AlertDescription>
			</Alert>
		{:else}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>Rankings didn't load.</AlertTitle>
				<AlertDescription>
					{failedOnHold(errorKind)
						? AGREEMENTS_REQUIRED_MESSAGE
						: errorKind === 'throttled'
							? 'Too many requests in a short time. Wait a minute, then try again.'
							: 'Something went wrong on our side. Wait a moment, then try again.'}
				</AlertDescription>
				{@render retryAction()}
			</Alert>
		{/if}
	{:else if feed.status === 'loading' || feed.status === 'idle'}
		<LoadingState label="Loading rankings…" variant="list" />
	{:else if feed.areaTooSmall}
		<div class="grid justify-items-start gap-4">
			<p role="status" class="max-w-md text-muted">Too few players in this area to rank them.</p>
			<Button variant="outline" size="sm" onclick={everywhere}>Show everywhere</Button>
		</div>
	{:else if feed.entries.length === 0}
		<p role="status" class="max-w-md text-muted">
			No one is ranked in {label}{where ? ` in ${where}` : ''} yet.
		</p>
	{:else}
		<div class="grid gap-8">
			<Alert data-testid="demonstration-notice">
				<InfoIcon aria-hidden="true" />
				<AlertTitle>Demonstration figures</AlertTitle>
				<AlertDescription>
					These ranks and ratings are demonstration figures while the rating method is being built.
				</AlertDescription>
			</Alert>
			<div>
				<ItemGroup aria-label={title}>
					<!-- Keyed by place in the list: a player repeated across two pages shows twice. -->
					{#each feed.entries as entry, index (index)}
						<PlayerRow
							id={rowId(index)}
							code={entry.code}
							name={entry.displayName}
							rank={entry.rank}
							note={entry.importedReliability !== null
								? `Reliability from an external rating ${formatReliability(entry.importedReliability)}`
								: undefined}
							ratings={[
								{
									value: entry.rating,
									reliability: entry.reliability,
									provisional: entry.provisional
								}
							]}
						/>
					{/each}
				</ItemGroup>
				{#if feed.moreStatus === 'error'}
					<Alert
						class="mt-4"
						variant={feed.moreErrorKind === 'network' ? 'default' : 'destructive'}
					>
						{#if feed.moreErrorKind === 'network'}
							<WifiOffIcon aria-hidden="true" />
							<AlertTitle>You're offline.</AlertTitle>
							<AlertDescription>
								More players need a connection. Check it, then choose Show more again.
							</AlertDescription>
						{:else if feed.moreErrorKind === 'unauthenticated'}
							<CircleAlertIcon aria-hidden="true" />
							<AlertTitle>You're not signed in.</AlertTitle>
							<AlertDescription>
								<Button variant="link" size="inline" href={resolve(ROUTES.login)}>Sign in</Button> to
								see more players.
							</AlertDescription>
						{:else}
							<CircleAlertIcon aria-hidden="true" />
							<AlertTitle>More players didn't load.</AlertTitle>
							<AlertDescription>
								{failedOnHold(feed.moreErrorKind)
									? AGREEMENTS_REQUIRED_MESSAGE
									: feed.moreErrorKind === 'throttled'
										? 'Too many requests in a short time. Wait a minute, then choose Show more again.'
										: 'Something went wrong on our side. Wait a moment, then choose Show more again.'}
							</AlertDescription>
						{/if}
					</Alert>
				{/if}
				<div class="mt-4 flex flex-wrap items-center justify-between gap-3">
					<p class="text-base text-muted">
						Rankings list at most the top {RANKING_DEPTH} players.
					</p>
					{#if feed.hasMore}
						<Button
							variant="outline"
							size="sm"
							aria-disabled={busy}
							aria-busy={busy}
							onclick={() => {
								if (!busy) void more();
							}}
						>
							Show more
						</Button>
					{/if}
				</div>
			</div>
		</div>
	{/if}
</Section>

<p class="mt-8 max-w-md text-muted">
	You choose whether you appear in rankings in
	<Button variant="link" size="inline" href={resolve(ROUTES.profilePrivacy)}>
		Privacy settings
	</Button>.
</p>
