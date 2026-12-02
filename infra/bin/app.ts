// CDK entry point. Every name derives from APP_ID and APP_ENV (TC-011, TC-017), read from the
// repo root's .env.<APP_ENV>. Deploy with `make infra-deploy` (ENV=dev by default).
import { App } from 'aws-cdk-lib';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ApiStack } from '../lib/api-stack.ts';
import { AuthStack } from '../lib/auth-stack.ts';
import { WebStack } from '../lib/web-stack.ts';

const appEnv = process.env.APP_ENV ?? 'dev';
if (appEnv !== 'dev' && appEnv !== 'prod') throw new Error(`APP_ENV must be dev or prod, not ${appEnv}`);
const envFile = fileURLToPath(new URL(`../../.env.${appEnv}`, import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const appId = process.env.APP_ID ?? 'example-strategy-app';
const app = new App();

const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.AWS_REGION ?? 'us-west-2' };

// Prod is hosted on AWS; dev runs locally, so only its auth stack is deployed.
// Order: api -> web (routes /api/* to it) -> auth (callback from web; writes settings for both).
const api =
  appEnv === 'prod'
    ? new ApiStack(app, `${appId}-${appEnv}-api`, {
        env,
        appId,
        appEnv,
        backendDir: fileURLToPath(new URL('../../backend', import.meta.url)),
      })
    : undefined;
const web = api
  ? new WebStack(app, `${appId}-${appEnv}-web`, {
      env,
      appId,
      appEnv,
      frontendDir: fileURLToPath(new URL('../../frontend', import.meta.url)),
      api: api.functionUrl,
    })
  : undefined;

new AuthStack(app, `${appId}-${appEnv}-auth`, {
  env,
  appId,
  appEnv,
  // Where the web app runs; login redirects back here. Comma-separated in APP_URLS.
  // Prod's address comes from the web stack; dev defaults to the local shell.
  appUrls: (process.env.APP_URLS ?? (appEnv === 'prod' ? '' : 'http://localhost:5173')).split(',').filter(Boolean),
  googleClientId: process.env.GOOGLE_CLIENT_ID || undefined,
  web,
});
