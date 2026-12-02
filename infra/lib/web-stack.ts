import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import type { Construct } from 'constructs';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface ManifestEntry {
  id: string;
  title: string;
  order: number;
  requiresAuth: boolean;
  url?: string;
}

export interface WebStackProps extends StackProps {
  appId: string;
  appEnv: 'dev' | 'prod';
  /** The repo's `frontend/` folder; built output is read from `shell/dist` and `modules/*\/dist`. */
  frontendDir: string;
}

/** Production module list: same entries, each loaded from CloudFront at `/modules/[id]/`. */
export function productionManifest(modules: ManifestEntry[]) {
  return { modules: modules.map((m) => ({ ...m, url: `/modules/${m.id}/remoteEntry.js` })) };
}

/** The web app on S3 + CloudFront (app-deploy-aws AC1). Private bucket, HTTPS only. */
export class WebStack extends Stack {
  readonly bucket: s3.Bucket;
  readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: WebStackProps) {
    super(scope, id, props);
    const { appId, appEnv, frontendDir } = props;

    this.bucket = new s3.Bucket(this, 'Site', {
      bucketName: `${appId}-${appEnv}-web-${this.account}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      // Only build output lives here; a deploy recreates it.
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    this.distribution = new cloudfront.Distribution(this, 'Cdn', {
      comment: `${appId}-${appEnv}-web`,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      },
      defaultRootObject: 'index.html',
      // Client-side routes (/macro, /auth/callback, …) load the app shell.
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 200,
        responsePagePath: '/index.html',
        ttl: Duration.seconds(0),
      })),
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
    });

    const noCache = [s3deploy.CacheControl.fromString('public, max-age=0, must-revalidate')];
    const manifestFile = join(frontendDir, 'shell', 'public', 'modules.manifest.json');
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as { modules: ManifestEntry[] };

    // Shell at the root, with the production module list generated here (CloudFront paths).
    new s3deploy.BucketDeployment(this, 'Shell', {
      sources: [
        s3deploy.Source.asset(join(frontendDir, 'shell', 'dist'), { exclude: ['modules.manifest.json'] }),
        s3deploy.Source.jsonData('modules.manifest.json', productionManifest(manifest.modules)),
      ],
      destinationBucket: this.bucket,
      cacheControl: noCache,
      distribution: this.distribution,
      distributionPaths: ['/*'],
      prune: false, // modules and config.json live in the same bucket
    });

    // Each module at /modules/[id]/ (built with that base path).
    for (const m of manifest.modules) {
      const dir = join(frontendDir, 'modules', m.id, 'dist');
      if (!existsSync(dir)) continue;
      new s3deploy.BucketDeployment(this, `Module-${m.id}`, {
        sources: [s3deploy.Source.asset(dir)],
        destinationBucket: this.bucket,
        destinationKeyPrefix: `modules/${m.id}/`,
        cacheControl: noCache,
        prune: false,
      });
    }

    new CfnOutput(this, 'WebUrl', { value: `https://${this.distribution.distributionDomainName}` });
  }
}
