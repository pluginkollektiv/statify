/**
 * Create an auto-refresh supervisor.
 *
 * Runs a periodic callback and exposes start/stop hooks. The callback may
 * return a Promise; rejections are swallowed so the next tick still fires.
 *
 * @param options            Configuration.
 * @param options.intervalMs Interval in milliseconds.
 * @param options.refresh    Callback. May return a Promise.
 * @return Supervisor instance.
 */
export function createAutoRefresh(options: {
	intervalMs: number;
	refresh: () => unknown;
}): { start: () => void; stop: () => void } {
	const { intervalMs, refresh } = options;
	let handle: ReturnType<typeof setInterval> | null = null;

	function tick(): void {
		Promise.resolve()
			.then(refresh)
			.catch(() => {
				/* keep the timer alive on error */
			});
	}

	function stop(): void {
		if (handle !== null) {
			clearInterval(handle);
			handle = null;
		}
	}

	function start(): void {
		stop();
		handle = setInterval(tick, intervalMs);
	}

	return { start, stop };
}
