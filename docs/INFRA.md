# Infrastructure

**Not migrated.** Max Cinema runs on Vercel + Neon today, as described in `DEPLOY.md`. This file
records that setup and the AWS Mumbai target the client asked for ("AWS Mumbai only, auto-scaling
for Fridays; PostgreSQL, Redis, S3, SQS"), with a phased plan to get there. Nothing below the
"Target" heading exists yet.

## Today

| Piece          | Service                                                                                            | Notes                                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| App            | Vercel (Next.js 16, Fluid compute)                                                                 | One project. Preview deploy per branch, production on `main`.                                           |
| Database       | Neon Postgres                                                                                      | Pooled `DATABASE_URL` for queries, direct `DATABASE_URL_UNPOOLED` for migrations and realtime `LISTEN`. |
| Realtime       | Postgres `LISTEN/NOTIFY` (`src/lib/realtime/bus.ts`)                                               | SSE for seat maps and the staff inbox.                                                                  |
| Rate limits    | Postgres `rate_limits` table (`src/lib/http.ts`)                                                   | Fixed windows, shared by all instances.                                                                 |
| Scheduled jobs | Vercel cron `/api/cron/maintenance`; GitHub Actions schedule for `/api/cron/monitor` (every 5 min) | Hobby crons run daily only, hence the GitHub schedule.                                                  |
| Email          | Resend                                                                                             | Tickets and OTPs.                                                                                       |
| WhatsApp       | Meta WhatsApp Cloud API                                                                            | Signed webhook `/api/whatsapp/webhook`.                                                                 |
| Payments       | Razorpay                                                                                           | Checkout, payment links, refunds, signed webhook. Card and UPI data never touch our servers.            |
| AI             | Google Gemini (optional)                                                                           | Off when `GEMINI_API_KEY` is blank or the admin kill switch is on; guided mode keeps working.           |
| Files          | Generated on request                                                                               | Ticket PDFs, ICS and QR images are rendered per request; posters come from TMDB.                        |

Data residency today: Vercel functions and Neon run in the region chosen at setup. Neon has no
India region, so the database sits in Singapore (`sin1`). That does **not** meet "data in India";
the AWS move below fixes it.

## Target: AWS Mumbai

Everything in **ap-south-1 (Mumbai)**. Backups copy to **ap-south-2 (Hyderabad)**, so data never
leaves India.

```
Cloudflare (WAF, DDoS, TLS)
  └─ CloudFront (static assets, image cache)
       └─ ALB ─ ECS Fargate service "web" (Next.js standalone), 2–20 tasks, 3 AZs
                 ├─ RDS PostgreSQL 16, Multi-AZ, KMS-encrypted
                 ├─ ElastiCache Redis (cluster mode off, Multi-AZ)
                 ├─ S3 (tickets, posters, logs)
                 └─ SQS queues ─ ECS service "worker" (notifications, webhooks, refunds)
EventBridge Scheduler ─ cron jobs (maintenance, monitor, daily report)
Secrets Manager + KMS ─ all secrets
CloudWatch ─ logs (180 days), metrics, alarms → SNS → on-call
```

### Compute

- **ECS Fargate** running the Next.js standalone build (`output: "standalone"`) in a container.
  Preferred over Lambda because SSE streams and Postgres `LISTEN` need long-lived processes.
- Alternative: Lambda via **OpenNext/SST**. Cheaper when idle, but SSE needs Lambda response
  streaming and realtime must move to Redis first. Choose this only if traffic stays low outside
  weekends.
- **Auto-scaling for Fridays:** scheduled scaling raises the minimum from 2 to 6 tasks every
  **Thursday 18:00 IST** (bookings open for Friday releases) and drops it back on **Sunday 23:00
  IST**. Target tracking on top keeps CPU at 55% and ALB requests per target under 400, between
  2 and 20 tasks. Release-day overrides (big films) are a one-line change to the schedule.

### Data

| Need           | Service                                                             | Settings                                                                                                                                               |
| -------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PostgreSQL     | RDS PostgreSQL 16, Multi-AZ                                         | Storage encrypted with a KMS customer-managed key, TLS required, RDS Proxy for pooling, PITR 35 days                                                   |
| Redis          | ElastiCache for Redis, Multi-AZ, encryption in transit and at rest  | Rate limits (replaces the `rate_limits` table), seat-hold locks (`SET NX PX`), SSE fan-out (pub/sub, replaces `LISTEN/NOTIFY`), short caches           |
| Object storage | S3, SSE-KMS, versioning on, public access blocked                   | Buckets: `tickets` (PDFs, lifecycle 2 years), `media` (posters, served via CloudFront), `logs` (180+ days, then Glacier)                               |
| Queues         | SQS standard queues, each with a dead-letter queue (max 5 receives) | `notifications` (email, WhatsApp, reminders), `webhooks` (Razorpay and Meta events after signature check), `refunds` (gateway refund calls with retry) |
| Secrets        | Secrets Manager + KMS                                               | 90-day rotation (see `docs/SECURITY-OPS.md`); RDS password rotates with the managed Lambda                                                             |

Webhook handlers keep verifying signatures synchronously, store the event (idempotent by id) and
enqueue the work, so Razorpay and Meta always get a fast 200.

### Monitoring

- CloudWatch Logs for app, ALB and RDS, kept 180 days (CERT-In), exported to the `logs` bucket.
- Alarms to SNS → on-call (email, SMS, and the app's WhatsApp alert path): 5xx rate, p95 latency,
  ECS task count at max, RDS CPU and free storage, Redis memory, SQS DLQ depth > 0, queue age.
- The app's own `error_log` and `/api/cron/monitor` stay as they are, driven by EventBridge every 5
  minutes instead of GitHub Actions.

### Backups and disaster recovery

- RDS automated backups with **PITR for 35 days**; daily snapshots copied to **ap-south-2
  (Hyderabad)** with AWS Backup, kept 90 days.
- S3 versioning, and cross-region replication of `tickets` to Hyderabad.
- Targets: restore within **4 hours** (RPO 5 minutes via PITR), roll back a release within **10
  minutes** (redeploy the previous ECS task definition; migrations are expand/contract).

### Environments

| Environment | Account              | Deploys from                            | Data                                       |
| ----------- | -------------------- | --------------------------------------- | ------------------------------------------ |
| Staging     | Separate AWS account | Every push to `main` (CI)               | Seeded demo data, never real customer data |
| Production  | Separate AWS account | CI, after a GitHub environment approval | Live                                       |

Both are built from the same Terraform (or SST) stack with different sizes. Access through AWS
IAM Identity Center with MFA; no long-lived IAM users. CI deploys with GitHub OIDC roles.

### Cost sketch (monthly, on-demand, ap-south-1, rough)

| Item                                 | Size                                    | Approx. USD |
| ------------------------------------ | --------------------------------------- | ----------: |
| ECS Fargate web                      | 2 tasks × 1 vCPU/2 GB, more on weekends |          90 |
| ECS Fargate worker                   | 1 task × 0.5 vCPU/1 GB                  |          20 |
| ALB                                  | 1                                       |          25 |
| RDS PostgreSQL Multi-AZ              | db.t4g.medium, 100 GB gp3               |         140 |
| ElastiCache Redis                    | cache.t4g.small × 2                     |          55 |
| S3, CloudFront, SQS, Secrets Manager | light use                               |          25 |
| CloudWatch logs and alarms           | ~30 GB/month                            |          30 |
| NAT gateway                          | 1 (use VPC endpoints for S3/SQS)        |          40 |
| Backups and cross-region copies      |                                         |          20 |
| **Total, production**                |                                         |    **~445** |

Staging at minimum sizes (single-AZ, one task) adds about $120. Cloudflare Pro is $25. Reserved
instances or Savings Plans cut compute and RDS by about 30% after the first months.

## Migration plan

| Phase | What                                                                                                                           | Exit check                                                         |
| ----- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| 0     | Terraform/SST stack for networking, RDS, Redis, S3, SQS, Secrets Manager in a staging account                                  | `terraform plan` clean, staging reachable                          |
| 1     | Containerise (`output: "standalone"`, Dockerfile), deploy to staging ECS; CI deploy job switches from Vercel to ECS            | Full e2e suite and `scripts/smoke.ts` pass on staging              |
| 2     | Code changes behind env switches: Redis rate limiter and pub/sub bus, SQS producers and the worker, S3 for ticket PDFs         | Unit tests for both backends; load test 500 concurrent holds       |
| 3     | Production stack; copy data from Neon (`pg_dump` → `pg_restore`, then logical replication to catch up)                         | Row counts and checksums match                                     |
| 4     | Cut-over in a quiet window (Tuesday 02:00 IST): freeze writes for ~10 minutes, final sync, switch Cloudflare DNS to CloudFront | Smoke test on production; payments and WhatsApp webhooks repointed |
| 5     | Keep Vercel + Neon read-only for 14 days as fallback, then delete Neon data and record the deletion                            | Data only in India                                                 |

Until phase 4 the app stays on Vercel + Neon, and nothing in the code depends on AWS.
