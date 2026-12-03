import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export const config = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: process.env.JWT_SECRET ?? 'dev-super-secret-change-in-prod',
  databaseUrl:
    process.env.DATABASE_URL ?? 'postgresql://exchange:exchange@localhost:5438/order_matching',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6388',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
};
