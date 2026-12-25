const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fakeXhr = require('nise').fakeXhr;

/**
 * Minimal shape of the fake requests created by nise (no type definitions available).
 */
type FakeRequest = {
	method: string;
	url: string;
	async: boolean;
	requestHeaders: Record<string, string>;
	requestBody: string;
};

describe('Statify Snippet', () => {
	const snippetPath = require.resolve('../../js/snippet');
	const originals = new Map<PropertyKey, PropertyDescriptor | undefined>();
	let requests: FakeRequest[];
	let xhrMock: any;

	/**
	 * Override a global property for the current test, remembering the original for restoration.
	 *
	 * @param name  Property name.
	 * @param value Value to set.
	 */
	function mockGlobal(name: string, value: unknown): void {
		if (!originals.has(name)) {
			originals.set(
				name,
				Object.getOwnPropertyDescriptor(globalThis, name)
			);
		}
		Object.defineProperty(globalThis, name, {
			value,
			configurable: true,
			writable: true,
		});
	}

	beforeEach(() => {
		mockGlobal('statifyAjax', {
			url: 'https://wp.example.com/wp-json/statify/v1/track',
			nonce: '0123456789',
		});
		mockGlobal('document', {
			referrer: 'https://referrer.example.com/some/page/',
		});
		mockGlobal('location', {
			pathname: '/my/page/',
			search: '?arg=value',
		});

		xhrMock = fakeXhr.useFakeXMLHttpRequest();
		requests = [];
		xhrMock.onCreate = (xhr: FakeRequest) => requests.push(xhr);
		mockGlobal('XMLHttpRequest', xhrMock);
	});

	afterEach(() => {
		xhrMock.restore();

		// Restore (or remove) all mocked globals.
		for (const [name, descriptor] of originals) {
			if (descriptor) {
				Object.defineProperty(globalThis, name, descriptor);
			} else {
				delete (globalThis as any)[name];
			}
		}
		originals.clear();

		// Force re-evaluation of the snippet in the next test.
		delete require.cache[snippetPath];
	});

	it('should issue a single POST request to the REST endpoint', () => {
		require(snippetPath);

		assert.equal(requests.length, 1, 'Unexpected number of requests');
		assert.equal(requests[0].method, 'POST', 'Unexpected method');
		assert.equal(
			requests[0].url,
			'https://wp.example.com/wp-json/statify/v1/track',
			'Unexpected target URL'
		);
		assert.deepEqual(
			requests[0].requestHeaders,
			{
				'Content-Type': 'application/json',
			},
			'Unexpected request headers'
		);
		assert.equal(
			requests[0].requestBody,
			'{"referrer":"https://referrer.example.com/some/page/","target":"/my/page/?arg=value","nonce":"0123456789"}',
			'Unexpected request body'
		);
		assert.equal(requests[0].async, true, 'Request should be async');
	});

	it('should omit the nonce if not configured', () => {
		mockGlobal('statifyAjax', {
			url: 'https://wp.example.com/wp-json/statify/v1/track',
		});

		require(snippetPath);

		assert.equal(requests.length, 1, 'Unexpected number of requests');
		assert.equal(
			requests[0].requestBody,
			'{"referrer":"https://referrer.example.com/some/page/","target":"/my/page/?arg=value"}',
			'Unexpected request body'
		);
	});
});
