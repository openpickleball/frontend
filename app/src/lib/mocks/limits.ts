/** Count a request of the account and say whether it is over `limit` for the day. */
export function overDailyLimit(
	counts: Record<string, number>,
	email: string,
	limit: number
): boolean {
	counts[email] = (counts[email] ?? 0) + 1;
	return counts[email] > limit;
}
