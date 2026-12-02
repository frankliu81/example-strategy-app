// CDK entry point. Every name derives from APP_ID and APP_ENV (TC-011, TC-017), read from the
// repo root's .env.<APP_ENV>. Deploy with `make infra-deploy` (ENV=dev by default).
import { App } from 'aws-cdk-lib';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AuthStack } from '../lib/auth-stack.ts';

const appEnv = process.env.APP_ENV ?? 'dev';
if (appEnv !== 'dev' && appEnv !== 'prod') throw new Error(`APP_ENV must be dev or prod, not ${appEnv}`);
const envFile = fileURLToPath(new URL(`../../.env.${appEnv}`, import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const appId = process.env.APP_ID ?? 'example-strategy-app';
const app = new App();

new AuthStack(app, `${appId}-${appEnv}-auth`, {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.AWS_REGION ?? 'us-west-2' },
  appId,
  appEnv,
  // Where the web app runs; login redirects back here. Comma-separated in APP_URLS.
  appUrls: (process.env.APP_URLS ?? 'http://localhost:5173').split(','),
  googleClientId: process.env.GOOGLE_CLIENT_ID || undefined,
});
