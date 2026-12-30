const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { weekendBands } = require('../../js/dashboard/charts');

describe('Statify weekend bands', () => {
	/**
	 * Compose the bands for a chart area with evenly spaced columns.
	 *
	 * @param labels  Date labels.
	 * @param spacing Distance between two columns.
	 * @return Horizontal extent of each band.
	 */
	function bands(labels: string[], spacing: number): number[][] {
		const nodes = weekendBands(labels).compose({
			area: {
				x1: 40,
				y2: 0,
				width: spacing * (labels.length - 1),
				height: 100,
			},
			axes: { x: { project: (_: string, i: number) => i * spacing } },
		});
		return nodes.map((n: any) => [n.attrs.x, n.attrs.x + n.attrs.width]);
	}

	it('covers Saturday and Sunday with touching bands', () => {
		// Friday to Monday.
		const labels = ['2026-02-06', '2026-02-07', '2026-02-08', '2026-02-09'];
		assert.deepEqual(bands(labels, 100), [
			[90, 190],
			[190, 290],
		]);
	});

	it('does not draw outside the chart area', () => {
		// Saturday first, Sunday last.
		const labels = [
			'2026-02-07',
			'2026-02-08',
			'2026-02-09',
			'2026-02-10',
			'2026-02-11',
			'2026-02-12',
			'2026-02-13',
			'2026-02-14',
			'2026-02-15',
		];
		const result = bands(labels, 100);
		assert.deepEqual(result[0], [40, 90]);
		assert.deepEqual(result[result.length - 1], [790, 840]);
	});
});
