import { z } from "zod";
import { config } from "dotenv";
config({ path: `.env.${process.env.NODE_ENV ?? 'development'}` })

const envSchema = z.object({
    DB_TYPE: z.enum(["postgres", "mysql"]).default("postgres"),
    DB_DATABASE: z.string(),
    DB_HOST: z.string(),
    DB_USERNAME: z.string(),
    DB_PASSWORD: z.string(),
    DB_PORT: z.coerce.number().default(5432),
    PORT: z.coerce.number().default(3000),
    REDIS_HOST: z.string().default('localhost'),
    REDIS_PORT: z.coerce.number().default(6379),
    REDIS_QUEUE_DB: z.coerce.number().default(1),
    REDIS_CACHE_DB: z.coerce.number().default(2),
    REDIS_USERNAME: z.string().optional(),
    REDIS_PASSWORD: z.string().optional(),
    NODE_ENV: z.enum(["development", "production", "test"]).optional().default("development"),
    JWKS_URI: z.string().optional(),
    // JWT configuration
    JWT_EMAIL_VERIFICATION_SECRET: z.string(),
    JWT_ACCESS_TOKEN_SECRET: z.string(),
    JWT_REFRESH_TOKEN_SECRET: z.string(),
    JWT_PASSWORD_RESET_SECRET: z.string(),
    JWT_EMAIL_VERIFICATION_EXPIRES_IN: z.coerce.number().default(1000*60*60*60),
    JWT_ACCESS_TOKEN_EXPIRES_IN: z.coerce.number().default(1000*60*60*15),
    JWT_REFRESH_TOKEN_EXPIRES_IN: z.coerce.number().default(1000*60*60*24*7),
    JWT_PASSWORD_RESET_EXPIRES_IN: z.coerce.number().default(1000*60*60*60),

    // SMTP configuration
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().optional(),
    SMTP_SECURE: z.boolean().default(false), // true for 465, false for other ports
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),

    // CLIENT URL
    CLIENT_URL: z.string().default("http://localhost:3000"),

    // OAUTH configuration
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GOOGLE_REDIRECT_URI: z.string().optional(),
})

export const env = envSchema.parse(process.env);

export type EnvSchema = z.infer<typeof envSchema> 