# Runbook: AWS account security (personal account)

Harden the personal AWS account before the first deploy (TC-010). Claude walks through the AWS console in the owner's browser step by step, with the owner present. Re-check quarterly (steps 2 and 4).

> **Status:** Draft v1. Run it once per account before the first deploy; re-check quarterly.

## Ground rules for Claude

- The owner types every password and MFA code and approves every sign-in. Claude never enters credentials.
- Claude never creates, reveals, copies or stores access keys or secrets.
- Before anything destructive (deleting keys, users or resources), Claude stops, shows what it found and waits for an explicit OK.
- Findings go in the log at the bottom, **in a dated `context/[yyyy-mm-dd]-aws-account-setup-and-security.md`** (gitignored), never in this file: no account ids, emails or resource names in git.
- Region: decide at step 0 (default `us-west-2`).
- Claude can do steps 1–7 from the terminal (`aws login`) or in the browser (Claude in Chrome); the terminal is quicker and easier to review.

## 0. Pre-flight

- [ ] Owner signs in as root (steps 1–3 only); MFA prompt works.
- [ ] Note whether the account predates 2025-07-15 (legacy free tier: always-free offers apply; S3's 12-month allowance has expired).

## 1. Root user

- [ ] Root MFA on; prefer a passkey or hardware key, authenticator app as backup.
- [ ] Root has **no access keys** (if any: show → deactivate → delete with OK).
- [ ] No root signing certificates or CloudFront key pairs.
- [ ] Contact info and **alternate contacts** (billing, security, operations) point to the owner's personal email.
- [ ] The root email account itself has MFA (owner checks).

## 2. Audit IAM

- [ ] List users, roles, groups, identity providers; anything unrecognized → review → delete with OK.
- [ ] Every IAM user's access keys with last-used date; unused or unknown → deactivate → delete.
- [ ] IAM Access Analyzer (account analyzer, free): review external-access findings.

## 3. Billing protection

- [ ] Billing preferences: Free Tier usage alerts and billing alerts on.
- [ ] AWS Budgets: `[APP_ID]-monthly-1usd` (alert at actual > $1 and forecast > $1) and `[APP_ID]-monthly-5usd` (actual and forecast). Target ≈ $0–1/month; $20/month is not acceptable for this project.
- [ ] Cost Anomaly Detection: AWS services monitor, email on anomalies > $5.
- [ ] IAM access to billing enabled.

## 4. Sweep for leftovers

- [ ] Bills: last 3 months by service and region.
- [ ] Resource Explorer (all regions): EC2, NAT gateways, EBS, Elastic IPs, RDS, Lambda, S3, load balancers. Unexpected → show → delete with OK.

## 5. Account-wide guardrails

- [ ] S3 account-level **Block Public Access**: all on.
- [ ] CloudTrail: one multi-region trail, management events (first copy free), to a private bucket with 90-day lifecycle.
- [ ] Optional: GuardDuty 30-day trial, then decide (small ongoing cost; needs a TC entry if kept).

## 6. Day-to-day identity

- [ ] IAM user for the owner with its own MFA (virtual MFA via `aws iam create-virtual-mfa-device --bootstrap-method QRCodePNG`; the owner scans and enables it) and a console password the owner sets; admin via a group. **No access keys.**
- [ ] CLI: `aws login --profile [profile]` (AWS CLI 2.32+) signs in through the browser with the IAM user's password + MFA and gives short-lived credentials. A dedicated profile per project; Claude always passes `--profile`, so work profiles are never touched.
- [ ] Root: only for the bootstrap (also via `aws login`, no root keys), then `aws logout --profile [root profile]`; root goes back in the drawer.
- Why not IAM Identity Center: it needs AWS Organizations and console-only setup; with `aws login` an IAM user gets the same short-lived CLI credentials, which is simpler for a one-person account.

## 7. Deployment access

- [ ] `cdk bootstrap` in the app region from the SSO session.
- [ ] GitHub Actions (when used): IAM OIDC provider for GitHub + deploy role limited to this repository and `main`. No keys in GitHub secrets.
- [ ] Deploy role scoped to the stack's services (CloudFormation, Lambda, DynamoDB, S3, CloudFront, EventBridge, Cognito, SSM, pass-role for stack roles).

## 8. After the first deploy (cost hygiene, TC-010)

- [ ] DynamoDB provisioned, ≤ 25 RCU / 25 WCU in total; on-demand only briefly for backfills.
- [ ] Lambdas 128–512 MB, timeouts set, reserved concurrency capped (e.g. 5).
- [ ] Log retention 30 days.
- [ ] Buckets private; CloudFront with Origin Access Control; versioning on the history bucket.
- [ ] No NAT gateway, EC2 or always-on compute.
