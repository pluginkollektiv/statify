/*
 * ClassicPress does not ship a working wp.apiFetch. This tiny, original
 * subset covers the surface Statify uses (path/method/headers/JSON) plus
 * the middleware helpers some core inline scripts still call, so nothing
 * throws. Regular WordPress keeps the core wp-api-fetch and never loads it.
 */
import type {
	APIFetchMiddleware,
	APIFetchOptions,
	FetchHandler,
} from '@wordpress/api-fetch';

type ApiFetchConfig = {
	url?: string;
	nonce?: string;
};

type RestError = {
	code: string;
	message: string;
	data?: unknown;
};

/**
 * The subset of wp.apiFetch provided by this polyfill.
 */
type ApiFetchPolyfill = {
	(options?: APIFetchOptions): Promise<any>;
	use: (middleware: APIFetchMiddleware) => void;
	setFetchHandler: (handler: FetchHandler) => void;
	createNonceMiddleware: (nonce?: string) => APIFetchMiddleware;
	createRootURLMiddleware: (rootConfig?: {
		url?: string;
	}) => APIFetchMiddleware;
};

// The global scope before the polyfill is installed, i.e. nothing is guaranteed to exist.
const root = globalThis as unknown as {
	statifyApiFetchConfig?: ApiFetchConfig;
	wp?: { apiFetch?: unknown };
};

// Middlewares are called with (options, next), the last step performs the fetch.
const middlewares: APIFetchMiddleware[] = [];
let fetchHandler: FetchHandler | null = null;

/**
 * Read the localized config lazily, so it is always the current value.
 */
function getConfig(): ApiFetchConfig {
	const cfg = root.statifyApiFetchConfig;
	return cfg && typeof cfg === 'object' ? cfg : {};
}

/**
 * Build the request URL from the localized REST root and a relative path.
 *
 * @param options Request options.
 */
function buildUrl(options: APIFetchOptions): string {
	if (options.url) {
		return options.url;
	}

	const rootUrl = getConfig().url || '';
	const base = rootUrl.endsWith('/') ? rootUrl : rootUrl + '/';
	const path = String(options.path || '').replace(/^\/+/, '');
	return base + path;
}

/**
 * Run the middleware chain and finally perform the request.
 *
 * @param options Request options.
 */
function runMiddlewares(options: APIFetchOptions): Promise<any> {
	let index = 0;

	function next(): Promise<any> {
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

/**
 * Assemble the request headers.
 *
 * @param options Request options.
 * @param hasBody Does the request have a JSON body?
 */
function getHeaders(
	options: APIFetchOptions,
	hasBody: boolean
): Record<string, string> {
	const headers: Record<string, string> = { ...options.headers };

	// The wp_rest nonce authorizes the request against the REST API. It is
	// the default; a middleware may have set X-WP-Nonce already, in which
	// case that value is kept.
	const { nonce } = getConfig();
	if (!headers['X-WP-Nonce'] && nonce) {
		headers['X-WP-Nonce'] = nonce;
	}

	if (hasBody) {
		headers['Content-Type'] = 'application/json';
	}

	return headers;
}

/**
 * Convert a failed response to the error shape of the REST API.
 *
 * @param response Response object.
 * @param body     Parsed response body.
 */
function parseError(response: Response, body: any): RestError {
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

/**
 * Perform the request using the Fetch API.
 *
 * @param options Request options.
 */
function defaultFetchHandler(options: APIFetchOptions): Promise<any> {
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
			let parsed: unknown = null;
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

/**
 * Create a middleware that sets the nonce header.
 *
 * @param nonce Nonce value.
 */
function createNonceMiddleware(nonce?: string): APIFetchMiddleware {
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

/**
 * Create a middleware that falls back to the root URL, if the request has no target.
 *
 * @param rootConfig     Root configuration.
 * @param rootConfig.url Root URL.
 */
function createRootURLMiddleware(rootConfig?: {
	url?: string;
}): APIFetchMiddleware {
	return (options, next) => {
		options = options || {};

		const rootUrl = rootConfig ? rootConfig.url : null;
		if (rootUrl && !options.url && !options.path) {
			options.url = rootUrl;
		}

		return next(options);
	};
}

const apiFetch: ApiFetchPolyfill = (options) => runMiddlewares(options || {});

apiFetch.use = (middleware) => {
	middlewares.push(middleware);
};
apiFetch.setFetchHandler = (handler) => {
	fetchHandler = handler;
};
apiFetch.createNonceMiddleware = createNonceMiddleware;
apiFetch.createRootURLMiddleware = createRootURLMiddleware;

// Install onto wp, keeping any existing apiFetch that is already a function
// (e.g. a leftover ClassicPress object) but filling in the missing statics.
root.wp = root.wp || {};

if (typeof root.wp.apiFetch === 'function') {
	const existing = root.wp.apiFetch as Partial<ApiFetchPolyfill>;

	if (typeof existing.use !== 'function') {
		existing.use = apiFetch.use;
	}
	if (typeof existing.setFetchHandler !== 'function') {
		existing.setFetchHandler = apiFetch.setFetchHandler;
	}
	if (typeof existing.createNonceMiddleware !== 'function') {
		existing.createNonceMiddleware = apiFetch.createNonceMiddleware;
	}
	if (typeof existing.createRootURLMiddleware !== 'function') {
		existing.createRootURLMiddleware = apiFetch.createRootURLMiddleware;
	}
} else {
	root.wp.apiFetch = apiFetch;
}
