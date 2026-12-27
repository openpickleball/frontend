<script lang="ts">
	import { resolve } from '$app/paths';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Item,
		ItemActions,
		ItemContent,
		ItemDescription,
		ItemGroup,
		ItemTitle
	} from '#lib/ui/item/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { PRIVACY_ROWS, RANKING_ROWS } from './settings.js';
	import type { VisibilityKey } from './types.js';

	/**
	 * How community stats work (frontend#795): who is counted, how to opt out and when it takes
	 * effect. The rules are the backend's (ADR 0153, and ADR 0143 for the public totals), and the
	 * Privacy Policy covers the same rules. The Community page has three charts that count players,
	 * how ratings are spread (frontend#792) and ratings by age and by gender (frontend#801), so what
	 * they do is in the present tense. The chart by state and the totals that anyone can see are not
	 * shown yet, so those say "will". Change that as each one shows.
	 */

	/** The settings that leave a player out, the widest first. Each row opens its switch. */
	const WAYS_OUT: readonly { key: VisibilityKey; text: string }[] = [
		{
			key: 'ranking',
			text: 'Turn it off to be left out of every chart about players. You also leave rankings, and you no longer see where you stand.'
		},
		{
			key: 'age_group',
			text: 'Turn it off to be left out of the chart by age. Other players no longer see your age.'
		},
		{
			key: 'gender_division',
			text: "Turn it off to be left out of the chart by gender. Other players no longer see your gender, or your mixed, men's and women's doubles ratings."
		},
		{
			key: 'city_region',
			text: 'Turn it off to be left out of the chart by state. Other players no longer see your city and region, and you leave the rankings for your area.'
		},
		{
			key: 'area_ranking',
			text: 'Turn it off to be left out of the chart by state, and still show your city and region.'
		}
	];

	/** The switch's own label, so a row always has the name the player finds on the page it opens. */
	const labelOf = (key: VisibilityKey) =>
		[...PRIVACY_ROWS, ...RANKING_ROWS].find((row) => row.key === key)?.label;

	const text = 'grid max-w-md gap-4 text-muted';
	const list = 'grid list-disc gap-2 pl-5';
</script>

<div class={['mt-4', text]}>
	<p class="font-semibold text-secondary">
		Three charts count OPEN's players today: how ratings are spread, ratings by age and ratings by
		gender. A chart by state will come later. This page says how all of them work, so you can choose
		now.
	</p>
	<p data-testid="community-today">
		The <Button variant="link" size="inline" href={resolve(ROUTES.community)}>
			Community page
		</Button>
		shows how ratings are spread, how they vary by age and gender, how many matches are played in OPEN,
		and how OPEN's predictions turned out in a published test and in OPEN's own matches. Only the charts
		of ratings count players.
	</p>
	<p>
		Community stats are charts about OPEN as a whole. Every signed-in player can see them, counted
		or not. No chart names a player or links to one.
	</p>
</div>

<Section title="Who is counted">
	<div class={text}>
		<p>A chart about players counts you, unless you opt out, when all of these are true:</p>
		<ul class={list}>
			<li>You are 18 or older.</li>
			<li>You appear in rankings.</li>
			<li>
				Your rating has settled. A new rating, or one that just changed after a match, may not be
				counted yet.
			</li>
		</ul>
		<p>
			Players under 18 are never counted in a chart about players. The chart by age uses your age on
			January 1, so it first counts you the year after you turn 18.
		</p>
		<p>
			A chart by age or gender counts you only while other signed-in players can see that detail
			about you. A chart by state will work the same way.
		</p>
	</div>
</Section>

<Section title="How to opt out">
	<p class="max-w-md text-muted">
		Use the settings you already have. Each row opens its setting. There is no separate setting for
		community stats.
	</p>
	<ItemGroup class="mt-4 border-t border-line">
		{#each WAYS_OUT as way (way.key)}
			<li>
				<Item>
					{#snippet child({ props })}
						<a href={resolve(`${ROUTES.profilePrivacy}#privacy-${way.key}`)} {...props}>
							<ItemContent>
								<ItemTitle>{labelOf(way.key)}</ItemTitle>
								<ItemDescription class="max-w-md">{way.text}</ItemDescription>
							</ItemContent>
							<ItemActions><ChevronRightIcon aria-hidden="true" /></ItemActions>
						</a>
					{/snippet}
				</Item>
			</li>
		{/each}
	</ItemGroup>
</Section>

<Section title="When it takes effect">
	<div class={text}>
		<p>
			A change takes effect at each chart's next update, not right away. The same goes for deleting
			your account.
		</p>
		<ul class={list}>
			<li>How ratings are spread: updated once a week.</li>
			<li>Charts by age and by gender: updated once a month. A chart by state will be too.</li>
		</ul>
		<p>If an update fails, it can take longer.</p>
	</div>
</Section>

<Section title="How small groups are protected">
	<div class={text}>
		<p>
			A range of ratings shows only with at least 10 players. A group by age or gender shows only
			with at least 20, and a group by state will need at least 20 too. Numbers are rounded.
		</p>
		<p>
			This lowers the risk that a chart says something about one person. It doesn't remove it.
			Someone who already knows most of a small group could still learn a little about the rest.
		</p>
		<p>To keep players under 18 out, OPEN may check your age even if you hide it.</p>
	</div>
</Section>

<Section title="What you can't opt out of">
	<div class={text}>
		<p>
			Totals about matches, such as how many were played in a month, include every confirmed match
			that isn't disputed or on hold as a possible repeat, whoever played it. That includes matches
			of players under 18 and of players who left rankings.
		</p>
		<p>The Community page shows them rounded down, and says "fewer than 10" for a small number.</p>
		<p>
			The charts of predictions in OPEN's matches also count matches whoever played them. They show
			a percentage only for a group of 20 matches or more.
		</p>
		<p>
			OPEN will also publish a few rounded totals that anyone can see, such as how many players have
			a rating. They will include every player with a rating and an active account, whatever their
			age or settings.
		</p>
		<p>These totals name nobody.</p>
	</div>
</Section>
