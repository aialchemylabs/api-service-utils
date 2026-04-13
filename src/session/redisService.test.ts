import { beforeEach, describe, expect, it, vi } from 'vitest';

interface FakeClient {
	connect: ReturnType<typeof vi.fn>;
	ping: ReturnType<typeof vi.fn>;
	quit: ReturnType<typeof vi.fn>;
	on: ReturnType<typeof vi.fn>;
	set: ReturnType<typeof vi.fn>;
	setEx: ReturnType<typeof vi.fn>;
	get: ReturnType<typeof vi.fn>;
	del: ReturnType<typeof vi.fn>;
	exists: ReturnType<typeof vi.fn>;
}

let lastClient: FakeClient;
const handlers: Record<string, () => void> = {};

const makeFakeClient = (): FakeClient => {
	const client: FakeClient = {
		connect: vi.fn(async () => {
			handlers.connect?.();
			handlers.ready?.();
		}),
		ping: vi.fn(async () => 'PONG'),
		quit: vi.fn(async () => 'OK'),
		on: vi.fn((event: string, fn: () => void) => {
			handlers[event] = fn;
			return client;
		}),
		set: vi.fn(async () => 'OK'),
		setEx: vi.fn(async () => 'OK'),
		get: vi.fn(async () => null),
		del: vi.fn(async () => 1),
		exists: vi.fn(async () => 1),
	};
	return client;
};

vi.mock('redis', () => ({
	createClient: vi.fn(() => {
		lastClient = makeFakeClient();
		return lastClient;
	}),
}));

import { RedisSessionService } from './redisService.js';

describe('RedisSessionService', () => {
	beforeEach(() => {
		for (const key of Object.keys(handlers)) delete handlers[key];
	});

	it('connects, pings, and reports connected', async () => {
		const svc = new RedisSessionService({ url: 'redis://user:pw@localhost:6379' });
		await svc.connect();
		expect(lastClient.connect).toHaveBeenCalled();
		expect(lastClient.ping).toHaveBeenCalled();
		expect(svc.isConnected()).toBe(true);
	});

	it('throws when operations are called before connect', async () => {
		const svc = new RedisSessionService({ url: 'redis://localhost:6379' });
		await expect(svc.getSession('k')).rejects.toThrow(/not connected/i);
	});

	it('serializes JSON on setSession and uses setEx with a ttl', async () => {
		const svc = new RedisSessionService({ url: 'redis://localhost:6379' });
		await svc.connect();
		await svc.setSession('k', { a: 1 }, 60);
		expect(lastClient.setEx).toHaveBeenCalledWith('k', 60, '{"a":1}');
	});

	it('parses JSON on getSession', async () => {
		const svc = new RedisSessionService({ url: 'redis://localhost:6379' });
		await svc.connect();
		lastClient.get.mockResolvedValueOnce('{"hello":"world"}');
		const value = await svc.getSession<{ hello: string }>('k');
		expect(value).toEqual({ hello: 'world' });
	});

	it('returns null when getSession misses', async () => {
		const svc = new RedisSessionService({ url: 'redis://localhost:6379' });
		await svc.connect();
		const value = await svc.getSession('missing');
		expect(value).toBeNull();
	});

	it('disconnects cleanly', async () => {
		const svc = new RedisSessionService({ url: 'redis://localhost:6379' });
		await svc.connect();
		await svc.disconnect();
		expect(lastClient.quit).toHaveBeenCalled();
	});
});
