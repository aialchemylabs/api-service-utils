import { describe, expect, it } from 'vitest';
import { generateBodyHash, generateSignature, isTimestampValid, signRequest, verifySignature } from './signing.js';

const SECRET = 'test-secret';

describe('generateBodyHash', () => {
	it('hashes the empty string deterministically', () => {
		expect(generateBodyHash('')).toBe(generateBodyHash(''));
	});

	it('produces different hashes for different bodies', () => {
		expect(generateBodyHash('a')).not.toBe(generateBodyHash('b'));
	});
});

describe('isTimestampValid', () => {
	it('accepts a recent timestamp', () => {
		expect(isTimestampValid(Date.now())).toBe(true);
	});

	it('rejects a timestamp outside tolerance', () => {
		expect(isTimestampValid(Date.now() - 10 * 60 * 1000, 2)).toBe(false);
	});
});

describe('signRequest', () => {
	it('produces headers that verify', () => {
		const headers = signRequest(SECRET, {
			method: 'POST',
			path: '/api/resource',
			body: '{"a":1}',
			client: 'test-client',
			userId: 'user-1',
			keyId: 'key-1',
		});

		expect(headers['X-Client']).toBe('test-client');
		expect(headers['X-User-Id']).toBe('user-1');
		expect(headers['X-Key-Id']).toBe('key-1');

		const bodyHash = generateBodyHash('{"a":1}');
		const timestampMs = Number(headers['X-Timestamp']);
		expect(verifySignature(SECRET, headers['X-Signature'], timestampMs, 'POST', '/api/resource', bodyHash)).toBe(true);
	});

	it('omits optional headers when not supplied', () => {
		const headers = signRequest(SECRET, { method: 'GET', path: '/x', client: 'c' });
		expect(headers['X-User-Id']).toBeUndefined();
		expect(headers['X-Key-Id']).toBeUndefined();
	});

	it('rejects stale timestamps', () => {
		expect(() =>
			signRequest(SECRET, {
				method: 'GET',
				path: '/x',
				client: 'c',
				timestampMs: Date.now() - 10 * 60 * 1000,
			}),
		).toThrow(/clock skew/i);
	});
});

describe('verifySignature', () => {
	it('fails when the secret is wrong', () => {
		const ts = Date.now();
		const bodyHash = generateBodyHash('');
		const sig = generateSignature(SECRET, ts, 'GET', '/x', bodyHash);
		expect(verifySignature('wrong', sig, ts, 'GET', '/x', bodyHash)).toBe(false);
	});

	it('fails when the body is tampered', () => {
		const ts = Date.now();
		const sig = generateSignature(SECRET, ts, 'GET', '/x', generateBodyHash('original'));
		expect(verifySignature(SECRET, sig, ts, 'GET', '/x', generateBodyHash('tampered'))).toBe(false);
	});

	it('returns false for malformed signatures instead of throwing', () => {
		const ts = Date.now();
		const bodyHash = generateBodyHash('');
		expect(verifySignature(SECRET, 'deadbeef', ts, 'GET', '/x', bodyHash)).toBe(false);
	});
});
