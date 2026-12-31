const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const { dailyToMonthly } = require('../../js/dashboard/util');
const { renderTotals } = require('../../js/dashboard/tables');

describe('Statify dashboard dates', () => {
	const tz = process.env.TZ;
	// A negative offset, where UTC midnight is still the previous day.
	process.env.TZ = 'America/New_York';

	after(() => {
		if (tz === undefined) {
			delete process.env.TZ;
		} else {
			process.env.TZ = tz;
		}
		delete (globalThis as any).document;
		delete (globalThis as any).wp;
	});

	it('keeps the first day of a month in that month', () => {
		assert.deepEqual(
			dailyToMonthly({ '2026-01-01': 5, '2026-02-01': 7 }).visits,
			{ 2026: { 1: 5, 2: 7 } }
		);
	});

	it('renders the totals without a first day', () => {
		const element = (): any => ({
			children: [],
			classList: { add() {} },
			querySelectorAll: () => [],
			appendChild(child: any) {
				this.children.push(child);
			},
		});
		const table = element();
		(globalThis as any).document = { createElement: element };
		(globalThis as any).wp = {
			i18n: {
				__: (s: string) => s,
				_n: (s: string) => s,
				sprintf: (s: string) => s,
			},
		};

		renderTotals(table, { today: 0, alltime: 0, since: null }, [], {
			formatNumber: String,
		});

		assert.equal(table.children[2].children[1].textContent, '');
	});
});
