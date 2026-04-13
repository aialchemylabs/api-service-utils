export interface SignRequestOptions {
	/** HTTP method (GET, POST, etc.) */
	method: string;
	/** Request path (without query params) */
	path: string;
	/** Request body (empty string for GET requests) */
	body?: string;
	/** Client identifier, written to the X-Client header */
	client: string;
	/** User ID, written to the X-User-Id header */
	userId?: string;
	/** Optional key ID for key rotation */
	keyId?: string;
	/** Custom timestamp in milliseconds since the epoch (for testing) */
	timestampMs?: number;
	/** Clock skew tolerance in minutes (default 2) */
	toleranceMinutes?: number;
}

export interface SignedRequestHeaders {
	'X-Signature': string;
	'X-Timestamp': string;
	'X-Client': string;
	'X-User-Id'?: string;
	'X-Key-Id'?: string;
}
