import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AuthStack } from '../lib/auth-stack.ts';

function synth(googleClientId?: string) {
  const app = new App();
  const stack = new AuthStack(app, 'test-app-dev-auth', {
    appId: 'test-app', appEnv: 'dev', appUrls: ['http://localhost:5173'], googleClientId,
  });
  return Template.fromStack(stack);
}

test('names derive from APP_ID and APP_ENV', () => {
  const t = synth();
  t.hasResourceProperties('AWS::Cognito::UserPool', { UserPoolName: 'test-app-dev-users' });
  t.hasResourceProperties('AWS::Cognito::UserPoolDomain', { Domain: 'test-app-dev' });
  t.hasResourceProperties('AWS::Cognito::UserPoolClient', { ClientName: 'test-app-dev-web', GenerateSecret: false });
});

test('the web client also allows the local MCP server\'s loopback callback', () => {
  synth().hasResourceProperties('AWS::Cognito::UserPoolClient', {
    CallbackURLs: Match.arrayWith(['http://localhost:5173/auth/callback', 'http://localhost:8765/callback']),
    ExplicitAuthFlows: Match.absent(),
  });
});

test('Google secret is a NoEcho parameter, never in the template', () => {
  const t = synth('fake-client-id.apps.googleusercontent.com');
  t.hasParameter('GoogleClientSecret', { NoEcho: true });
  t.hasResourceProperties('AWS::Cognito::UserPoolIdentityProvider', {
    ProviderName: 'Google',
    ProviderDetails: Match.objectLike({ client_secret: { Ref: 'GoogleClientSecret' } }),
  });
  t.hasResourceProperties('AWS::Cognito::UserPoolClient', { SupportedIdentityProviders: ['Google'] });
});

test('no Google client id: no identity provider yet', () => {
  assert.equal(Object.keys(synth().findResources('AWS::Cognito::UserPoolIdentityProvider')).length, 0);
});
