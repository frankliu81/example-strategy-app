import assert from 'node:assert/strict';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ApiStack } from '../lib/api-stack.ts';
import { WebStack } from '../lib/web-stack.ts';

function fakeDirs() {
  const root = mkdtempSync(join(tmpdir(), 'repo-'));
  mkdirSync(join(root, 'backend/app'), { recursive: true });
  for (const d of ['frontend/shell/dist', 'frontend/shell/public']) mkdirSync(join(root, d), { recursive: true });
  writeFileSync(join(root, 'frontend/shell/dist/index.html'), '');
  writeFileSync(join(root, 'frontend/shell/public/modules.manifest.json'), JSON.stringify({ modules: [] }));
  return root;
}

function synth() {
  // No bundling in tests: assets aren't built, only the templates.
  const app = new App({ context: { 'aws:cdk:bundling-stacks': [] } });
  const env = { account: '111111111111', region: 'us-west-2' };
  const root = fakeDirs();
  const api = new ApiStack(app, 'test-app-prod-api', { env, appId: 'test-app', appEnv: 'prod', backendDir: join(root, 'backend'), originSecret: 'secret' });
  const web = new WebStack(app, 'test-app-prod-web', { env, appId: 'test-app', appEnv: 'prod', frontendDir: join(root, 'frontend'), api: api.functionUrl, originSecret: 'secret' });
  return { api: Template.fromStack(api), web: Template.fromStack(web) };
}

test('tables named from APP_ID/APP_ENV, provisioned within the free tier, user table recoverable', () => {
  const { api } = synth();
  api.hasResourceProperties('AWS::DynamoDB::Table', {
    TableName: 'test-app-prod-public',
    ProvisionedThroughput: { ReadCapacityUnits: 5, WriteCapacityUnits: 5 },
  });
  api.hasResourceProperties('AWS::DynamoDB::Table', {
    TableName: 'test-app-prod-user',
    PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
  });
});

test('API runs on one capped Lambda with a Function URL', () => {
  const { api } = synth();
  api.hasResourceProperties('AWS::Lambda::Function', {
    FunctionName: 'test-app-prod-api',
    Handler: 'app.lambda_handler.handler',
    Architectures: ['arm64'],
    MemorySize: 1769,
    ReservedConcurrentExecutions: 5,
    Environment: { Variables: Match.objectLike({ SSM_PREFIX: '/test-app/prod/' }) },
  });
  api.resourceCountIs('AWS::Lambda::Url', 1);
});

test('CloudFront sends /api/* to the Lambda, uncached, forwarding the login token', () => {
  const { web } = synth();
  web.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: Match.objectLike({
      CacheBehaviors: [Match.objectLike({ PathPattern: '/api/*', AllowedMethods: Match.arrayWith(['PUT', 'POST']) })],
    }),
  });
  web.hasResourceProperties('AWS::CloudFront::CachePolicy', {
    CachePolicyConfig: Match.objectLike({
      DefaultTTL: 0,
      ParametersInCacheKeyAndForwardedToOrigin: Match.objectLike({
        HeadersConfig: { HeaderBehavior: 'whitelist', Headers: ['Authorization'] },
      }),
    }),
  });
});

test('only CloudFront reaches the API: the Lambda gets the secret, the API origin sends it', () => {
  const { api, web } = synth();
  api.hasResourceProperties('AWS::Lambda::Function', {
    FunctionName: 'test-app-prod-api',
    Environment: { Variables: Match.objectLike({ ORIGIN_SECRET: 'secret' }) },
  });
  const [dist] = Object.values(web.findResources('AWS::CloudFront::Distribution'));
  assert.match(JSON.stringify(dist.Properties.DistributionConfig.Origins), /x-origin-verify.*secret/);
});
