type PolyfillOptions = {
	path?: string;
	url?: string;
	method?: string;
	headers?: Record<string, string>;
	data?: unknown;
};
type PolyfillMiddleware = (
	options: PolyfillOptions,
	next: (options?: PolyfillOptions) => Promise<unknown>
) => Promise<unknown>;
type PolyfillFetchHandler = (options: PolyfillOptions) => Promise<unknown>;

(function (root: any) {
	// ClassicPress does not ship a working wp.apiFetch. This tiny, original
	// subset covers the surface Statify uses (path/method/headers/JSON) plus
	// the middleware helpers some core inline scripts still call, so nothing
	// throws. Regular WordPress keeps the core wp-api-fetch and never loads it.

	// Read the localized config lazily so it is always the current value.
	function getConfig(): { url?: string; nonce?: string } {
		const cfg = root.statifyApiFetchConfig;
		return cfg && typeof cfg === 'object' ? cfg : {};
	}

	// Build the request URL from the localized REST root and a relative path.
	function buildUrl(options: PolyfillOptions): string {
		if (options.url) {
			return options.url;
		}

		const rootUrl = getConfig().url || '';
		const base = rootUrl.endsWith('/') ? rootUrl : rootUrl + '/';
		const path = String(options.path || '').replace(/^\/+/, '');
		return base + path;
	}

	// A small middleware chain. Each middleware is called with (options, next).
	// next() runs the next step; the last step performs the fetch.
	const middlewares: PolyfillMiddleware[] = [];
	let fetchHandler: PolyfillFetchHandler | null = null;

	function runMiddlewares(options: PolyfillOptions): Promise<unknown> {
		let index = 0;

		function next(): Promise<unknown> {
			// Run the next registered middleware, or fall through to the handler.
			const middleware = middlewares[index++];
			if (typeof middleware === 'function') {
				return middleware(options, next);
			}

			const transport = fetchHandler || defaultFetchHandler;
			return transport(options);
		}

		return next();
	}

	function getHeaders(
		options: PolyfillOptions,
		hasBody: boolean
	): Record<string, string> {
		const headers: Record<string, string> = { ...options.headers };

		// The wp_rest nonce authorizes the request against the REST API. It is
		// the default; a middleware may have set X-WP-Nonce already, in which
		// case that value is kept.
		if (!headers['X-WP-Nonce'] && getConfig().nonce) {
			headers['X-WP-Nonce'] = getConfig().nonce!;
		}

		if (hasBody) {
			headers['Content-Type'] = 'application/json';
		}

		return headers;
	}

	function parseError(
		response: Response,
		body: any
	): { code: string; message: string; data: unknown } {
		let code = 'statify_rest_error';
		let message = String(response.status) + ' ' + response.statusText;
		let data: unknown;

		if (body && typeof body === 'object') {
			if (body.code) {
				code = body.code;
			}
			if (body.message) {
				message = body.message;
			}
			if ('data' in body) {
				data = body.data;
			}
		}

		return { code, message, data };
	}

	function defaultFetchHandler(options: PolyfillOptions): Promise<unknown> {
		const method = (options.method || 'GET').toUpperCase();
		const hasBody =
			typeof options.data !== 'undefined' && options.data !== null;

		const requestOptions: RequestInit = {
			method,
			headers: getHeaders(options, hasBody),
			cache: 'no-store',
		};

		if (hasBody) {
			requestOptions.body = JSON.stringify(options.data);
		}

		return fetch(buildUrl(options), requestOptions).then((response) => {
			return response.text().then((text) => {
				let parsed = null;
				if (text) {
					try {
						parsed = JSON.parse(text);
					} catch {
						parsed = null;
					}
				}

				if (!response.ok) {
					throw parseError(response, parsed);
				}

				return parsed;
			});
		});
	}

	function apiFetch(options?: PolyfillOptions): Promise<unknown> {
		return runMiddlewares(options || {});
	}

	// Middleware factories provided for compatibility with core inline scripts.
	function createNonceMiddleware(nonce?: string): PolyfillMiddleware {
		return (options, next) => {
			options = options || {};

			if (nonce) {
				if (
					typeof options.headers !== 'object' ||
					options.headers === null
				) {
					options.headers = {};
				}
				options.headers['X-WP-Nonce'] = nonce;
			}

			return next(options);
		};
	}

	function createRootURLMiddleware(rootConfig?: {
		url?: string;
	}): PolyfillMiddleware {
		return (options, next) => {
			options = options || {};

			const rootUrl = rootConfig ? rootConfig.url : null;
			if (rootUrl && !options.url && !options.path) {
				options.url = rootUrl;
			}

			return next(options);
		};
	}

	apiFetch.use = (middleware: PolyfillMiddleware) => {
		middlewares.push(middleware);
	};
	apiFetch.setFetchHandler = (handler: PolyfillFetchHandler) => {
		fetchHandler = handler;
	};
	apiFetch.createNonceMiddleware = createNonceMiddleware;
	apiFetch.createRootURLMiddleware = createRootURLMiddleware;

	// Install onto wp, keeping any existing apiFetch that is already a function
	// (e.g. a leftover ClassicPress object) but filling in the missing statics.
	root.wp = root.wp || {};
	const existingApiFetch = root.wp.apiFetch;

	if (typeof existingApiFetch === 'function') {
		if (typeof existingApiFetch.use !== 'function') {
			existingApiFetch.use = apiFetch.use;
		}
		if (typeof existingApiFetch.setFetchHandler !== 'function') {
			existingApiFetch.setFetchHandler = apiFetch.setFetchHandler;
		}
		if (typeof existingApiFetch.createNonceMiddleware !== 'function') {
			existingApiFetch.createNonceMiddleware =
				apiFetch.createNonceMiddleware;
		}
		if (typeof existingApiFetch.createRootURLMiddleware !== 'function') {
			existingApiFetch.createRootURLMiddleware =
				apiFetch.createRootURLMiddleware;
		}
	} else {
		root.wp.apiFetch = apiFetch;
	}
})(typeof window !== 'undefined' ? window : globalThis);
