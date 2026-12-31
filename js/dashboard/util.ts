/**
 * Convert daily to monthly data.
 *
 * @param data Daily data.
 * @return Monthly data.
 */
export function dailyToMonthly(data: DailyStats): MonthlyStats {
	const monthly = { visits: {} } as MonthlyStats;
	for (const [day, count] of Object.entries(data)) {
		const date = parseLocalDate(day);
		const year = date.getFullYear();
		const month = date.getMonth() + 1;

		if (!(year in monthly.visits)) {
			monthly.visits[year] = {};
		}
		monthly.visits[year][month] =
			count + (monthly.visits[year][month] || 0);
	}
	return monthly;
}

/**
 * Show a text message.
 *
 * @param element Element to add the message to.
 * @param text    Text message.
 * @private
 */
export function msg(element: HTMLElement, text: string): void {
	const p = document.createElement('p');
	p.textContent = text;
	element.innerHTML = '';
	element.appendChild(p);
}

/**
 * Parse a date-only string as a local calendar date.
 *
 * Dates are served as "YYYY-MM-DD" without a timezone. Building a Date from
 * the string directly interprets it as UTC, which shifts the day in
 * negative-offset regions. Split and rebuild so the local getters match the
 * calendar date shown.
 *
 * @param date Date-only string.
 * @return Local date.
 */
export function parseLocalDate(date: string): Date {
	const [y, m, d] = date.split('-').map(Number);
	return new Date(y, m - 1, d);
}

/**
 * Whether the given date falls on a weekend.
 *
 * @param date Local date.
 * @return Whether the date is a Saturday or Sunday.
 */
export function isWeekend(date: Date): boolean {
	return [0, 6].includes(date.getDay());
}
