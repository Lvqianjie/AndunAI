import {config} from 'dotenv'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {z} from 'zod'
export const root=fileURLToPath(new URL('../../../',import.meta.url))
export const path=(...parts:string[])=>resolve(root,...parts)
config({path:[process.env.ANDUN_ENV||path('.env'),path('../andun-ai/.env'),path('.env.example')]})
export const env=z.object({
 DATABASE_URL:z.string().url(),REDIS_URL:z.string().url(),JWT_SECRET:z.string().min(16),
 S3_ENDPOINT:z.string().url(),S3_BUCKET:z.string(),S3_ACCESS_KEY:z.string(),S3_SECRET_KEY:z.string(),
 DEEPSEEK_THINKING:z.literal('disabled').default('disabled'),DEEPSEEK_BASE_URL:z.string().url(),DEEPSEEK_MODEL:z.string().min(1),DEEPSEEK_API_KEY:z.string().optional(),LLM_MODEL_VISION:z.string().optional(),
 COACH_TIMEOUT_MS:z.coerce.number().positive(),GRADER_TIMEOUT_MS:z.coerce.number().positive()
}).parse(process.env)
