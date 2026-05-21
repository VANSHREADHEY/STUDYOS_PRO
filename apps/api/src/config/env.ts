import dotenv from 'dotenv';
import { z } from 'zod';
dotenv.config();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default('7d'),
  REDIS_URL: z.string().min(1),
  API_BASE_URL: z.string().default('http://localhost:4000'),

  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GOOGLE_REDIRECT_URI: z.string().min(1),

  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),

  YT_DEFAULT_PRIVACY: z.enum(['private', 'public', 'unlisted']).default('private'),
  YT_CATEGORY_ID: z.string().default('27'),
  WORKER_CONCURRENCY: z.coerce.number().default(2),
  RENDER_MAX_RETRIES: z.coerce.number().default(3),
  UPLOAD_MAX_RETRIES: z.coerce.number().default(3)
});

export const env = schema.parse(process.env);
