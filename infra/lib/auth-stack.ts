import { CfnOutput, CfnParameter, Duration, RemovalPolicy, SecretValue, Stack, type StackProps } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import type { Construct } from 'constructs';

export interface AuthStackProps extends StackProps {
  appId: string;
  appEnv: 'dev' | 'prod';
  appUrls: string[];
  /** Set after the Google OAuth client exists; its secret is a NoEcho deploy parameter. */
  googleClientId?: string;
}

/** Cognito user pool with Google sign-in and a public web client (authorization code + PKCE). */
export class AuthStack extends Stack {
  constructor(scope: Construct, id: string, props: AuthStackProps) {
    super(scope, id, props);
    const { appId, appEnv } = props;
    const name = (suffix: string) => `${appId}-${appEnv}-${suffix}`;
    const prod = appEnv === 'prod';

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
        callbackUrls: props.appUrls.map((u) => `${u}/auth/callback`),
        logoutUrls: props.appUrls.map((u) => `${u}/`),
      },
      supportedIdentityProviders: providers,
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(30), // session survives browser restarts (AC 7)
      preventUserExistenceErrors: true,
    });
    if (google) client.node.addDependency(google);

    const domainUrl = domain.baseUrl();
    new CfnOutput(this, 'UserPoolId', { value: pool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: client.userPoolClientId });
    new CfnOutput(this, 'Issuer', { value: `https://cognito-idp.${this.region}.amazonaws.com/${pool.userPoolId}` });
    new CfnOutput(this, 'CognitoDomain', { value: domainUrl });
    new CfnOutput(this, 'GoogleRedirectUri', { value: `${domainUrl}/oauth2/idpresponse` });
  }
}
