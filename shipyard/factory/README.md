# Shipyard prototype factory — experimental local runner

This is the new primary architecture, not another application-specific renderer. A designer creates a concept and declarative functional acceptance tests from a reviewed fictional brief; a coding agent writes a complete bespoke React source tree; a separate trusted runner builds it in an offline disposable container, runs Chromium desktop/mobile smoke checks and functional browser scenarios, and feeds bounded failures back to the coding agent. Up to three attempts; successful results remain private files for human review.

## Run on a dedicated disposable development machine

Requires Docker with an up-to-date engine, Node 22+, and a configured model supporting Chat Completions JSON mode. Build the trusted image first (network required only to fetch base image and approved dependencies):

```sh
docker build -t shipyard-factory:pilot shipyard/factory
node --test shipyard/factory/factory.test.mjs
node --test shipyard/factory/sandbox.test.mjs
# Set SHIPYARD_FACTORY_API_KEY in your shell/secret manager (never in the brief).
export SHIPYARD_FACTORY_MODEL=gpt-4.1-mini
node shipyard/factory/cli.mjs reviewed-fictional-brief.txt
```

Use a dedicated disposable VM, not a machine containing production credentials or other customers' data. Docker and browser isolation are experimental defence in depth, not a hardened multi-tenant sandbox. Browser sandbox limitations remain; no public/untrusted customer-generated builds on shared infrastructure until stronger VM isolation, security review, cost controls, egress restrictions, pinned image digest and full dependency lockfile are in place. The model API is called only from the host broker; the runtime receives only source and test data via stdin, no secrets, no host mounts, no Docker socket, no network, non-root user, bounded resources. No model-controlled npm install, shell execution or server code. Approved library versions are explicit but transitive dependencies are not locked yet.

The factory produces static HTML/JS/CSS, source JSON, two screenshots and report JSON with hashes, model token usage, attempts and acceptance-test results. The generated HTML is not trusted; inspect only within an isolated origin or disposable environment. Do not serve it on good-ship.co.uk or approve it automatically. Tests are useful but not proof of functional completeness or security. The designer tests are fixed throughout the repair loop; reviewers need to inspect functionality and assumptions independently. The test fixtures are hand-authored to validate infrastructure, not evidence of live model performance.

## Integration steps

1. Keep existing D1 intake, review and Drift handoff. The admin prototype workshop now exports the reviewed fictional brief as a text file for this CLI; no automated job is started. Legacy generation is a fallback behind a disclosure.
2. Run the independent factory on synthetic briefs from different domains. Measure costs, attempts, quality and time; do not require custom source per enquiry.
3. Add a dedicated worker and bounded authenticated job queue, idempotency, cancellation, per-job and daily monetary budgets, persistent evidence and a versioned artefact store. Keep model credentials outside sandbox.
4. Serve generated assets from an isolated per-preview origin or sandboxed opaque-origin iframe; enforce no credentials/no external requests; bind approval to exact artefact hashes and expiring recipient links. Never mix generated JS with the main application's origin.
5. Connect approved follow-up to Drift and pricing. No automatic publication or sending.

Cloudflare D1 is unchanged by this phase. The old declarative engine is a fallback, not the intended general-purpose builder. No new production feature flags or automatic processing.

## Private queue (optional pilot)

Apply `shipyard/migrations/0004_factory_jobs.sql` to the existing D1 database when ready. Set SHIPYARD_FACTORY_ENABLED=true and a separate randomly generated 32+ character SHIPYARD_FACTORY_WORKER_SECRET on Pages and on the dedicated worker. Set SHIPYARD_FACTORY_DAILY_JOBS=2 (default, max 10). Set SHIPYARD_FACTORY_ORIGIN to the trusted HTTPS origin and the existing factory model settings on the worker. Run `node shipyard/factory/worker.mjs` on that dedicated machine for one job; use an external service timer if desired. The workshop queues an explicitly reviewed fictional brief, shows job status and test evidence and can cancel. One running job at a time, 20-minute non-renewing lease, no automatic retries, maximum four model calls per job. These are usage caps, NOT a monetary guarantee; configure provider-side spend limits. Cancelled work cannot become ready but an in-flight call may cost money. Generated files remain on the worker (not Pages); no automatic preview or delivery yet. Keep the worker endpoint separate from customer paths and rate-limit it. Existing database is not modified by this commit.

Cancellation holds the single worker slot until the cancelled worker acknowledges it or its lease expires, to avoid overlapping builds. A new job is an explicit new request. The worker tests cover persistent artefacts, model usage, progress, cancellation, and refusal to follow redirects.

## Review and cross-domain evaluation

After a successful worker or CLI build, use `node shipyard/factory/review.mjs .shipyard-builds/<job-id>` on the dedicated VM. The loopback-only review server validates the exact source and asset digests, presents test evidence and screenshots, and embeds generated code in an opaque-origin sandbox on a separate loopback port. No public deployment or approval event is created. Browser-local persistence may be unavailable in the opaque iframe. This is not a hardened production sandbox. Keep it on the disposable VM and never expose or forward the local server publicly.

The five fictional evaluation briefs in `evaluation-briefs.json` are for live-model evaluation, not manually built apps. Evaluate each through the unchanged factory; record attempts, model tokens, test failures, and independent human assessment against the review criterion. No live generation has yet been verified by CI; CI runs synthetic fixtures and mocked model responses.
