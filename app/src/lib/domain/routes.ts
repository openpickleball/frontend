/**
 * The app's page paths, in one place. Pass them to `resolve()` to build a link, so a renamed
 * route fails `pnpm check`. An entry with a parameter takes its values as the second argument,
 * as `resolve(ROUTES.player, { code })` does, and `resolve()` types them. Older pages with a
 * parameter, such as `/matches/[code]`, are still written out where they are used.
 */
export const ROUTES = {
	home: '/',
	record: '/record',
	matches: '/matches',
	notifications: '/notifications',
	profile: '/profile',
	settings: '/settings',
	security: '/profile/security',
	twoFactor: '/profile/two-factor',
	passkeys: '/profile/passkeys',
	profileDetails: '/profile/details',
	profilePrivacy: '/profile/privacy',
	connectedApps: '/profile/connected-apps',
	profileData: '/profile/data',
	ratings: '/ratings',
	rankings: '/rankings',
	players: '/players',
	player: '/players/[code]',
	playerInsights: '/players/[code]/insights',
	playerMatches: '/players/[code]/matches',
	playerCompare: '/players/[code]/compare',
	playerInsightsHistory: '/players/[code]/insights/history',
	playerInsightsPartners: '/players/[code]/insights/partners',
	organizer: '/organizer',
	organizerNew: '/organizer/new',
	organizerPlatforms: '/organizer/platforms/[code]',
	organizerMembers: '/organizer/members/[code]',
	organizerInvite: '/organizer/invites/[key]',
	account: '/account',
	login: '/account/login',
	signup: '/account/signup',
	signOut: '/account/sign-out',
	passwordReset: '/account/password/reset',
	dataExport: '/account/export',
	sessions: '/account/sessions',
	linkConsent: '/link/consent',
	linkContinue: '/link/continue'
} as const;
