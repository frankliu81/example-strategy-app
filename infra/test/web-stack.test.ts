import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { AuthStack } from '../lib/auth-stack.ts';
import { productionManifest, WebStack } from '../lib/web-stack.ts';

/** A fake frontend build: shell + one module, plus the manifest. */
function fakeFrontend() {
  const dir = mkdtempSync(join(tmpdir(), 'frontend-'));
  for (const d of ['shell/dist', 'shell/public', 'modules/macro/dist']) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, 'shell/dist/index.html'), '<html></html>');
  writeFileSync(join(dir, 'modules/macro/dist/remoteEntry.js'), '');
  writeFileSync(join(dir, 'shell/public/modules.manifest.json'), JSON.stringify({
    modules: [{ id: 'macro', title: 'Macro', order: 1, requiresAuth: false, url: 'http://localhost:5174/remoteEntry.js' }],
  }));
  return dir;
}

function synth() {
  const app = new App();
  const env = { account: '111111111111', region: 'us-west-2' };
  const web = new WebStack(app, 'test-app-prod-web', { env, appId: 'test-app', appEnv: 'prod', frontendDir: fakeFrontend() });
  const auth = new AuthStack(app, 'test-app-prod-auth', { env, appId: 'test-app', appEnv: 'prod', appUrls: [], web });
  return { web: Template.fromStack(web), auth: Template.fromStack(auth) };
}

test('production module list loads every module from CloudFront paths, not localhost', () => {
  const { modules } = productionManifest([{ id: 'macro', title: 'Macro', order: 1, requiresAuth: false, url: 'http://localhost:5174/remoteEntry.js' }]);
  assert.equal(modules[0].url, '/modules/macro/remoteEntry.js');
});

test('site bucket is private and served only through CloudFront (OAC), HTTPS', () => {
  const { web } = synth();
  web.hasResourceProperties('AWS::S3::Bucket', {
    PublicAccessBlockConfiguration: { BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true },
  });
  web.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
  web.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: Match.objectLike({
      DefaultRootObject: 'index.html',
      DefaultCacheBehavior: Match.objectLike({ ViewerProtocolPolicy: 'redirect-to-https' }),
    }),
  });
  // App routes go to index.html via a CloudFront Function, so API 403/404s stay real.
  web.resourceCountIs('AWS::CloudFront::Function', 1);
  const dist = Object.values(web.findResources('AWS::CloudFront::Distribution'))[0] as { Properties: { DistributionConfig: Record<string, unknown> } };
  assert.equal(dist.Properties.DistributionConfig.CustomErrorResponses, undefined);
});

test('prod auth stack accepts the CloudFront callback and writes config.json for the shell', () => {
  const { auth } = synth();
  const client = Object.values(auth.findResources('AWS::Cognito::UserPoolClient'))[0] as { Properties: { CallbackURLs: unknown[] } };
  assert.equal(client.Properties.CallbackURLs.length, 2); // the CloudFront address and the local MCP loopback
  assert.match(JSON.stringify(client.Properties.CallbackURLs[0]), /auth\/callback/);
  assert.equal(client.Properties.CallbackURLs[1], 'http://localhost:8765/callback');
  assert.equal(Object.keys(auth.findResources('Custom::CDKBucketDeployment')).length, 1);
});

test('hosted MCP: the MCP URL is a registered resource server and the API gets the settings it needs', () => {
  const { auth } = synth();
  auth.hasResourceProperties('AWS::Cognito::UserPoolResourceServer', {
    Identifier: Match.anyValue(),
    Scopes: [{ ScopeName: 'tools', ScopeDescription: "Call the app's tools" }],
  });
  auth.hasResourceProperties('AWS::SSM::Parameter', { Name: '/test-app/prod/web-url' });
  // No MCP client in prod until the connector's redirect URI is known, so no client id parameter either.
  assert.equal(
    Object.values(auth.findResources('AWS::SSM::Parameter')).filter((r) => r.Properties.Name.endsWith('cognito-mcp-client-id')).length,
    0,
  );
});

test('one deployment carries config.json and the two OAuth discovery documents', () => {
  const { auth } = synth();
  const deployment = Object.values(auth.findResources('Custom::CDKBucketDeployment'))[0] as {
    Properties: { SourceObjectKeys: unknown[] };
  };
  assert.equal(deployment.Properties.SourceObjectKeys.length, 3);
});
