import crypto from 'node:crypto';
import type { SignRequestOptions, SignedRequestHeaders } from './signing.types.js';

/**
 * HMAC request signing utilities for API authentication.
 *
 * Signature format:
 *   X-Signature = HMAC-SHA256(secret, `${timestampMs}.${method}.${path}.${bodyHash}`)
 */

const DEFAULT_TOLERANCE_MINUTES = 2;

/** Generate SHA256 hash of the request body. */
export const generateBodyHash = (body: string): string => crypto.createHash('sha256').update(body).digest('hex');

/** Check if a timestamp (ms) is within the acceptable clock-skew tolerance. */
export const isTimestampValid = (timestampMs: number, toleranceMinutes = DEFAULT_TOLERANCE_MINUTES): boolean => {
	const toleranceMs = toleranceMinutes * 60 * 1000;
	return Math.abs(Date.now() - timestampMs) <= toleranceMs;
};

/** Generate the canonical HMAC-SHA256 signature for a request. */
export const generateSignature = (
	secret: string,
	timestampMs: number,
	method: string,
	path: string,
	bodyHash: string,
): string => {
	const payload = `${timestampMs}.${method}.${path}.${bodyHash}`;
	return crypto.createHmac('sha256', secret).update(payload).digest('hex');
};

/** Sign a request and return the HMAC authentication headers. */
export const signRequest = (secret: string, options: SignRequestOptions): SignedRequestHeaders => {
	const {
		method,
		path,
		body = '',
		client,
		userId,
		keyId,
		timestampMs = Date.now(),
		toleranceMinutes = DEFAULT_TOLERANCE_MINUTES,
	} = options;

	if (!isTimestampValid(timestampMs, toleranceMinutes)) {
		throw new Error(`Request timestamp is outside acceptable clock skew tolerance (\u00b1${toleranceMinutes} minutes)`);
	}

	const bodyHash = generateBodyHash(body);
	const signature = generateSignature(secret, timestampMs, method, path, bodyHash);

	const headers: SignedRequestHeaders = {
		'X-Signature': signature,
		'X-Timestamp': timestampMs.toString(),
		'X-Client': client,
	};

	if (userId) headers['X-User-Id'] = userId;
	if (keyId) headers['X-Key-Id'] = keyId;

	return headers;
};

/** Verify a request signature using timing-safe comparison. */
export const verifySignature = (
	secret: string,
	signature: string,
	timestampMs: number,
	method: string,
	path: string,
	bodyHash: string,
): boolean => {
	const expected = generateSignature(secret, timestampMs, method, path, bodyHash);
	const a = Buffer.from(signature, 'hex');
	const b = Buffer.from(expected, 'hex');
	if (a.length !== b.length) return false;
	return crypto.timingSafeEqual(a, b);
};
