import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import type { Construct } from 'constructs';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface ApiStackProps extends StackProps {
  appId: string;
  appEnv: 'dev' | 'prod';
  /** The repo's `backend/` folder (uv project). */
  backendDir: string;
  /** CloudFront sends it on every API request; the API refuses requests without it. */
  originSecret?: string;
}

/** The FastAPI app on one Lambda (Function URL) + the two DynamoDB tables (app-deploy-aws AC3). */
export class ApiStack extends Stack {
  readonly functionUrl: lambda.FunctionUrl;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);
    const { appId, appEnv, backendDir, originSecret } = props;
    const name = (suffix: string) => `${appId}-${appEnv}-${suffix}`;
    const prod = appEnv === 'prod';

    // Provisioned 5/5 each: 20 of the always-free 25 read and write units.
    const table = (suffix: string, pointInTimeRecovery: boolean) =>
      new dynamodb.Table(this, `${suffix}Table`, {
        tableName: name(suffix),
        partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
        sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
        billingMode: dynamodb.BillingMode.PROVISIONED,
        readCapacity: 5,
        writeCapacity: 5,
        pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: pointInTimeRecovery },
        removalPolicy: prod ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      });
    const publicTable = table('public', false);
    const userTable = table('user', true); // personal data: point-in-time recovery (TC-020)

    const ssmPrefix = `/${appId}/${appEnv}/`;
    const fn = new lambda.Function(this, 'Api', {
      functionName: name('api'),
      runtime: lambda.Runtime.PYTHON_3_12,
      architecture: lambda.Architecture.ARM_64,
      handler: 'app.lambda_handler.handler',
      code: lambda.Code.fromAsset(backendDir, {
        exclude: ['.venv', 'tests', '**/__pycache__', '.pytest_cache', '.ruff_cache', 'Dockerfile'],
        bundling: {
          image: lambda.Runtime.PYTHON_3_12.bundlingImage, // fallback; local bundling with uv runs first
          local: { tryBundle: (outputDir) => bundleWithUv(backendDir, outputDir) },
          environment: { BUNDLE_VERSION }, // unused by the build: it makes the asset hash change
        },
      }),
      memorySize: 1769, // one full CPU: less makes every request that computes wait (performance.md)
      timeout: Duration.seconds(15),
      reservedConcurrentExecutions: 5, // cost guard: at most 5 at once
      environment: {
        APP_ID: appId,
        APP_ENV: appEnv,
        SSM_PREFIX: ssmPrefix,
        ...(originSecret ? { ORIGIN_SECRET: originSecret } : {}),
      },
      logGroup: new logs.LogGroup(this, 'ApiLogs', {
        logGroupName: `/aws/lambda/${name('api')}`,
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });
    publicTable.grantReadWriteData(fn);
    userTable.grantReadWriteData(fn);
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ssm:GetParameters'],
        resources: [this.formatArn({ service: 'ssm', resource: 'parameter', resourceName: `${appId}/${appEnv}/*` })],
      }),
    );

    // Public URL; CloudFront routes /api/* here. Private endpoints check the login token.
    this.functionUrl = fn.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.NONE });
    new CfnOutput(this, 'ApiFunctionUrl', { value: this.functionUrl.url });
  }
}

/** The asset hash is taken from the sources: change this when `bundleWithUv` changes, or the
 * deploy keeps the package it built before. */
const BUNDLE_VERSION = 'bytecode-1';
/** uvicorn's server extras, for local runs: Mangum serves the app on Lambda. */
const NOT_ON_LAMBDA = ['uvloop', 'httptools', 'watchfiles', 'websockets'];

/** Installs the locked backend dependencies for Lambda (Linux, ARM) and copies `app/`. */
function bundleWithUv(backendDir: string, outputDir: string): boolean {
  const requirements = join(mkdtempSync(join(tmpdir(), 'api-req-')), 'requirements.txt');
  const run = (args: string[]) => execFileSync('uv', args, { cwd: backendDir, stdio: 'inherit' });
  run(['export', '--frozen', '--no-dev', '--no-hashes', '--no-emit-project', '--quiet', '-o', requirements,
    ...NOT_ON_LAMBDA.flatMap((p) => ['--no-emit-package', p])]);
  run(['pip', 'install', '--quiet', '-r', requirements, '--target', outputDir,
    '--python-platform', 'aarch64-manylinux2014', '--python-version', '3.12', '--only-binary=:all:']);
  cpSync(join(backendDir, 'app'), join(outputDir, 'app'), {
    recursive: true,
    filter: (src) => !src.includes('__pycache__'),
  });
  // Compiled here because Lambda's code folder is read-only: without this every cold start compiles
  // the source again (performance.md). `unchecked-hash` stays valid whatever the zip does to file
  // times; `-s`/`-p` make tracebacks name the Lambda path. Must be the Lambda's Python (3.12).
  run(['run', '--frozen', 'python', '-m', 'compileall', '-q', '-j', '0', '--invalidation-mode', 'unchecked-hash',
    '-s', outputDir, '-p', '/var/task', outputDir]);
  return true;
}
