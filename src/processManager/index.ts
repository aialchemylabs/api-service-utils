export {
	createProcessLock,
	initializeProcessManagement,
	isAnotherInstanceRunning,
	removeProcessLock,
} from './processManager.js';
export type { ProcessLockData, ProcessManagerConfig } from './processManager.types.js';
