import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';
import type { LoggerLike } from './logger.js';

/**
 * Express middleware factory that logs each HTTP request on response finish.
 */
export const createRequestLogger = (logger: LoggerLike): RequestHandler => {
	return (req: Request, res: Response, next: NextFunction): void => {
		const start = Date.now();
		res.on('finish', () => {
			logger.info('HTTP Request', {
				method: req.method,
				url: req.url,
				statusCode: res.statusCode,
				durationMs: Date.now() - start,
				userAgent: req.get('User-Agent'),
				ip: req.ip,
			});
		});
		next();
	};
};

/**
 * Express error-handling middleware factory.
 */
export const createErrorLogger = (logger: LoggerLike): ErrorRequestHandler => {
	return (error, req, res, next): void => {
		logger.error('HTTP Error', {
			error: error instanceof Error ? error.message : String(error),
			stack: error instanceof Error ? error.stack : undefined,
			method: req.method,
			url: req.url,
			statusCode: res.statusCode,
			userAgent: req.get('User-Agent'),
			ip: req.ip,
		});
		next(error);
	};
};

/**
 * Structured performance log helper.
 */
export const logPerformance = (
	logger: LoggerLike,
	operation: string,
	durationMs: number,
	metadata?: Record<string, unknown>,
): void => {
	logger.info('Performance', { operation, durationMs, metadata });
};
