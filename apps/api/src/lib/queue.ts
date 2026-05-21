import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { env } from '../config/env.js';
const connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
export const renderQueue = new Queue('render', { connection });
export const uploadQueue = new Queue('upload', { connection });
export const analyticsQueue = new Queue('analytics', { connection });
