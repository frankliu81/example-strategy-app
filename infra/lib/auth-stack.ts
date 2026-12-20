import { CfnOutput, CfnParameter, Duration, RemovalPolicy, SecretValue, Stack, type StackProps } from 'aws-cdk-lib';
import type * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';

export interface AuthStackProps extends StackProps {
  appId: string;
  appEnv: 'dev' | 'prod';
  appUrls: string[];
  /** Set after the Google OAuth client exists; its secret is a NoEcho deploy parameter. */
  googleClientId?: string;
  /** Production: the hosted web app. Its address becomes a login callback, and the pool's
   *  settings are written to its `/config.json` for the shell to read at startup. */
  web?: { bucket: s3.IBucket; distribution: cloudfront.IDistribution };
  /** Redirect URIs of the hosted MCP clients (a chat app's connector). Unknown until its first
   *  attempt shows the exact address, so prod has no MCP client until `MCP_CALLBACK_URLS` is set. */
  mcpCallbackUrls?: string[];
}

/** Cognito user pool with Google sign-in and a public web client (authorization code + PKCE). */
export class AuthStack extends Stack {
  constructor(scope: Construct, id: string, props: AuthStackProps) {
    super(scope, id, props);
    const { appId, appEnv } = props;
    const name = (suffix: string) => `${appId}-${appEnv}-${suffix}`;
    const prod = appEnv === 'prod';
    const appUrls = props.web
      ? [...props.appUrls, `https://${props.web.distribution.distributionDomainName}`]
      : props.appUrls;

    const pool = new cognito.UserPool(this, 'Users', {
      userPoolName: name('users'),
      featurePlan: cognito.FeaturePlan.ESSENTIALS, // free up to 10,000 monthly active users
      selfSignUpEnabled: false, // sign-in only through Google
      signInAliases: { email: true },
      standardAttributes: { email: { required: true, mutable: true } },
      deletionProtection: prod,
      removalPolicy: prod ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    const domain = pool.addDomain('Domain', {
      cognitoDomain: { domainPrefix: `${appId}-${appEnv}` },
    });

    const providers = [cognito.UserPoolClientIdentityProvider.COGNITO];
    let google: cognito.UserPoolIdentityProviderGoogle | undefined;
    if (props.googleClientId) {
      const secret = new CfnParameter(this, 'GoogleClientSecret', {
        type: 'String',
        noEcho: true,
        description: 'Google OAuth client secret (from .secrets/, never committed)',
      });
      google = new cognito.UserPoolIdentityProviderGoogle(this, 'Google', {
        userPool: pool,
        clientId: props.googleClientId,
        clientSecretValue: SecretValue.cfnParameter(secret),
        scopes: ['openid', 'email', 'profile'],
        attributeMapping: {
          email: cognito.ProviderAttribute.GOOGLE_EMAIL,
          emailVerified: cognito.ProviderAttribute.GOOGLE_EMAIL_VERIFIED,
          givenName: cognito.ProviderAttribute.GOOGLE_GIVEN_NAME,
          familyName: cognito.ProviderAttribute.GOOGLE_FAMILY_NAME,
        },
      });
      providers.splice(0, 1, cognito.UserPoolClientIdentityProvider.GOOGLE);
    }

    const client = pool.addClient('Web', {
      userPoolClientName: name('web'),
      generateSecret: false, // browser app: public client with PKCE
      authFlows: {},
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE],
        // The web app's own callbacks, plus the local MCP server's loopback sign-in (8765, mcp/signin.py).
        callbackUrls: [...appUrls.map((u) => `${u}/auth/callback`), 'http://localhost:8765/callback'],
        logoutUrls: appUrls.map((u) => `${u}/`),
      },
      supportedIdentityProviders: providers,
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(30), // session survives browser restarts (AC 7)
      preventUserExistenceErrors: true,
    });
    if (google) client.node.addDependency(google);

    // The hosted MCP server's client: its own key card, so its tokens work only on /api/mcp and a web
    // token never does. It has a secret because a chat app's servers can keep one (Cognito has no
    // dynamic client registration). Dev also allows the loopback callback used to test the server
    // with a Claude client (port 8766).
    const mcpCallbacks = [...(props.mcpCallbackUrls ?? []), ...(prod ? [] : ['http://localhost:8766/callback'])];
    const mcpClient = mcpCallbacks.length
      ? pool.addClient('Mcp', {
          userPoolClientName: name('mcp'),
          generateSecret: true,
          authFlows: {},
          oAuth: {
            flows: { authorizationCodeGrant: true },
            // openid + email only: never `aws.cognito.signin.user.admin`, which would let the token's
            // holder change their own email.
            scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL],
            callbackUrls: mcpCallbacks,
          },
          supportedIdentityProviders: providers,
          accessTokenValidity: Duration.hours(1),
          idTokenValidity: Duration.hours(1),
          refreshTokenValidity: Duration.days(30),
          preventUserExistenceErrors: true,
        })
      : undefined;
    if (mcpClient && google) mcpClient.node.addDependency(google);

    const domainUrl = domain.baseUrl();
    new CfnOutput(this, 'UserPoolId', { value: pool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: client.userPoolClientId });
    new CfnOutput(this, 'Issuer', { value: `https://cognito-idp.${this.region}.amazonaws.com/${pool.userPoolId}` });
    new CfnOutput(this, 'CognitoDomain', { value: domainUrl });
    if (mcpClient) new CfnOutput(this, 'McpClientId', { value: mcpClient.userPoolClientId });

    if (props.web) {
      // The API (Lambda) reads these at cold start (app/lambda_handler.py).
      const param = (key: string, value: string) =>
        new ssm.StringParameter(this, key, { parameterName: `/${appId}/${appEnv}/${key}`, stringValue: value });
      param('cognito-issuer', `https://cognito-idp.${this.region}.amazonaws.com/${pool.userPoolId}`);
      param('cognito-client-id', client.userPoolClientId);
      // The hosted MCP endpoint (app/mcp/http.py) accepts tokens from this client only, and names
      // itself by the site's address.
      const siteUrl = `https://${props.web.distribution.distributionDomainName}`;
      param('web-url', siteUrl);
      if (mcpClient) param('cognito-mcp-client-id', mcpClient.userPoolClientId);

      // Free for resource= (RFC 8707): the MCP URL is a registered resource server, so Cognito accepts
      // it from clients that send it and stamps it as the token's audience.
      pool.addResourceServer('McpResource', {
        userPoolResourceServerName: name('mcp'), // the name must not be a URL; the identifier is
        identifier: `${siteUrl}/api/mcp`,
        scopes: [{ scopeName: 'tools', scopeDescription: "Call the app's tools" }],
      });

      // Runtime login config for the hosted shell (no rebuild per environment), plus the two OAuth
      // discovery documents a connector reads (static; Cognito has no dynamic client registration and
      // its own metadata omits S256, so we describe it ourselves). No dot-less path is rewritten to the
      // app shell because `/.well-known` contains a dot.
      new s3deploy.BucketDeployment(this, 'WebConfig', {
        contentType: 'application/json',
        sources: [
          s3deploy.Source.jsonData('.well-known/oauth-protected-resource/api/mcp', {
            resource: `${siteUrl}/api/mcp`,
            authorization_servers: [siteUrl],
            bearer_methods_supported: ['header'],
            scopes_supported: ['openid', 'email'],
          }),
          s3deploy.Source.jsonData('.well-known/oauth-authorization-server', {
            issuer: siteUrl,
            authorization_endpoint: `${domainUrl}/oauth2/authorize`,
            token_endpoint: `${domainUrl}/oauth2/token`,
            response_types_supported: ['code'],
            grant_types_supported: ['authorization_code', 'refresh_token'],
            code_challenge_methods_supported: ['S256'],
            token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
            scopes_supported: ['openid', 'email'],
          }),
          s3deploy.Source.jsonData('config.json', {
            cognitoIssuer: `https://cognito-idp.${this.region}.amazonaws.com/${pool.userPoolId}`,
            cognitoClientId: client.userPoolClientId,
            cognitoDomain: domainUrl,
          }),
        ],
        destinationBucket: props.web.bucket,
        cacheControl: [s3deploy.CacheControl.fromString('public, max-age=0, must-revalidate')],
        distribution: props.web.distribution,
        distributionPaths: ['/config.json', '/.well-known/*'],
        prune: false,
      });
    }
    new CfnOutput(this, 'GoogleRedirectUri', { value: `${domainUrl}/oauth2/idpresponse` });
  }
}
