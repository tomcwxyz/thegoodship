# Cloudflare factory: stage 1 smoke experiment

This is a separate Worker, not a change to the Good Ship Pages deployment or D1.
It executes a fixed fictional React fixture using the existing sandbox runner.
It accepts no generated source or customer data. A secret is required, with
one container and two reservations per UTC day. No model API or R2 credentials
are sent into the image. The container is started with internet disabled and
explicitly destroyed; the inactivity timeout is a fallback. An unsuccessful
HTTPS probe is only supporting evidence, not proof of complete isolation.

## Deploy from a trusted cloud CI runner or authenticated development environment

Requires Workers Paid with Containers enabled, current Wrangler supporting
the Durable Object Container API and exports configuration, and Docker with
linux/amd64 build support. Run from this directory:

```sh
npx wrangler deploy --config wrangler.smoke.jsonc
npx wrangler secret put SHIPYARD_SMOKE_SECRET --config wrangler.smoke.jsonc
```

Use a unique randomly generated secret of at least 32 characters, stored in a
password manager. Set it locally without entering it in shell history. Use the
exact workers.dev URL printed by Wrangler:

```sh
read -rs SHIPYARD_SMOKE_SECRET
curl --fail-with-body --max-time 180 -X POST \
  -H "Authorization: Bearer $SHIPYARD_SMOKE_SECRET" \
  https://YOUR-EXACT-WORKER-URL/smoke
unset SHIPYARD_SMOKE_SECRET
```

Expected: unauthenticated POST returns 403; GET returns 404; authenticated
POST returns 200 only if bundle, mobile, desktop and interaction checks pass,
screenshots exist, egress probe fails, and destroy succeeds. A third daily
request should return 429. Inspect Cloudflare container metrics to independently
verify shutdown, network restrictions, resource consumption and absence of
unexpected requests. Do not expose the secret in logs or repository variables.

The current image inherits the existing prototype Dockerfile's unlocked
transitive dependencies and unpinned base digest. Do not use this image for
untrusted generated builds until those are pinned and the isolation is tested.
The cloud fixture tests the browser runtime, not production security or AI
generation. Delete the separate Worker when the experiment ends if not needed.

## Next gates

1. Record real cloud smoke results and correct any Chromium/container issues.
2. Add a private executor adapter, using a distinct disposable container per
   build attempt; preserve validated inputs/outputs and restrict egress.
3. Add workflow orchestration with explicit no-retry paid model steps,
   D1 leases and cancellation, spending limits, and private R2 artefact storage.
4. Isolated preview hosting, digest-bound human review, then live evaluation
   on the five existing fictional briefs.
5. Only after security review, privacy and end-to-end tests, enable pilot intake.

## Cloud-only GitHub Actions deployment (preferred)

After PR review and merge, create a GitHub Actions environment named
`shipyard-cloud-pilot` restricted to main, with deployment approval if available.
Configure the following **environment secrets**, not repository variables:
`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` (account-scoped to the target
Cloudflare account, Workers Scripts Write and Workers Containers Write and
only other permissions required for the registry/deployment), and
`SHIPYARD_SMOKE_SECRET` (unique randomly generated 32+ character secret).
Do not paste credentials into chat or commit them.

Run **Shipyard cloud pilot deployment** manually from main, initially with
the URL blank. Record the exact Worker URL from deploy output, wait for
Cloudflare provisioning to complete, then run the workflow with that URL
to perform the synthetic test. The second invocation redeploys the same
standalone pilot. No PR or scheduled execution has access to these secrets.
The workflow does not modify Pages or D1 or enable live intake.
