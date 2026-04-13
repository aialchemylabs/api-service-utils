import type winston from 'winston';

export interface LoggerFileTransportConfig {
	dir: string;
	combinedFilename?: string;
	errorFilename?: string;
}

export interface LoggerConfig {
	level?: string;
	service?: string;
	version?: string;
	file?: LoggerFileTransportConfig;
	extraTransports?: winston.transport[];
}

export type Logger = winston.Logger;
