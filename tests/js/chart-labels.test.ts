const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

describe('Statify chart labels', () => {
	const tz = process.env.TZ;
	const chartistPath = require.resolve('chartist');
	let charts: any;
	let fmt: any;
	let drawn: { data: any; options: any };

	before(() => {
		// A negative offset, where UTC midnight is still the previous day.
		process.env.TZ = 'America/New_York';

		// Capture what would be drawn, there is no DOM to draw into.
		require(chartistPath);
		require.cache[chartistPath]!.exports = {
			lineChart: (_: unknown, data: any, options: any) => {
				drawn = { data, options };
			},
			fixedScaleAxis: () => ({}),
		};
		(globalThis as any).wp = { i18n: { __: (s: string) => s } };

		charts = require('../../js/dashboard/charts');
		const Formats = require('../../js/dashboard/formats').default;
		fmt = new Formats('en-US');
	});

	after(() => {
		if (tz === undefined) {
			delete process.env.TZ;
		} else {
			process.env.TZ = tz;
		}
		delete require.cache[chartistPath];
		delete (globalThis as any).wp;
	});

	const root: any = { clientWidth: 1000 };

	/**
	 * X axis labels, as computed on one draw of the chart.
	 *
	 * @return Labels.
	 */
	function axisLabels(): string[] {
		return drawn.data.labels.map(drawn.options.axisX.labelInterpolationFnc);
	}

	it('keeps the daily month labels when the chart is drawn again', () => {
		charts.renderDaily(
			root,
			{ '2026-01-31': 1, '2026-02-01': 2, '2026-02-02': 3 },
			fmt
		);

		assert.deepEqual(axisLabels(), ['Jan', 'Feb', '']);
		assert.deepEqual(axisLabels(), ['Jan', 'Feb', '']);
		assert.equal(drawn.data.series[0][1].meta, '02/01/2026');
	});

	it('labels months and years in the calendar month they belong to', () => {
		charts.renderMonthly(
			root,
			{ visits: { 2024: { 12: 1 }, 2025: { 1: 2 }, 2026: { 2: 3 } } },
			fmt
		);

		assert.deepEqual(axisLabels(), ['', '2025', '']);
		assert.deepEqual(
			drawn.data.series[0].map((p: any) => p.meta),
			['Dec 2024', 'Jan 2025', 'Feb 2026']
		);
	});
});
