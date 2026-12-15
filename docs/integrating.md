# Using zatura on your own project

This guide takes you from zero to a trustworthy report on **your** payment
webhook. You do not need to do everything at once: each level adds a little
work and a lot more certainty.

| Level | You change | You learn |
| --- | --- | --- |
| [1. Smoke test](#level-1--smoke-test-no-code-change) | nothing | the endpoint rejects forged, malformed and oversized requests |
| [2. Probe](#level-2--add-the-probe) | one dev-only route | orders are credited **once**, never lost, never wrong |
| [3. Queues and strict apps](#level-3--queue-backed-or-strict-applications) | a second dev-only route, a delay | the same, for apps that credit later or only know existing orders |

> **Only run zatura against a server you own, in development.** It sends
> adversarial traffic. Targets other than localhost need `--allow-remote`, and a
> production system is never a good target.

## Before you start

You need three things:

1. **A supported provider.** zatura simulates **FedaPay** and **Paystack**. Run
   `npx zatura list` (after installing, see below) to see providers, events and
   scenarios.
2. **Your server running locally**, with the webhook route reachable, for
   example `http://localhost:3000/webhooks/fedapay`.
3. **The webhook secret your server uses to verify signatures.** Export it as
   an environment variable. It is never written to a file and never printed.

   ```bash
   export ZATURA_SECRET=your_webhook_secret
   ```

   The secret must be the **same value** on both sides. If zatura signs with one
   secret and your server verifies with another, every request is a 401. For
   Paystack, use the secret key (`sk_test_…`): see the README's Paystack notes.

Install zatura in the project you want to test:

```bash
npm install --save-dev @dannychronos/zatura
```

The package is scoped (`@dannychronos/zatura`) but the command is `zatura`, so
`npx zatura …` works once it is installed. To try it without installing, use
`npx @dannychronos/zatura …`; never run a bare `npx zatura` without installing,
because npm would look for an unrelated, unscoped package.

Node.js 20 or newer. zatura is a development tool: keep it in
`devDependencies`.

## Level 1 : smoke test (no code change)

Run zatura with only the target and the secret:

```bash
ZATURA_TARGET=http://localhost:3000/webhooks/fedapay npx zatura test
```

Because zatura cannot see your application state, anything about credits is
reported `unverified`. What it can still prove from HTTP answers alone:

- a forged signature is refused (`bad-signature`);
- a one-hour-old signature is refused (`stale-signature`);
- truncated JSON, a wrong content type and a 200 KB body do not crash the server
  (`malformed-body`, `bad-content-type`, `oversized-body`);
- the endpoint answers 2xx to a valid payment.

The run ends with exit code **2** ("nothing could be verified"), never with a
green report. That is deliberate: a `200 OK` does not prove an order was
credited once.

## Level 2 : add the probe

The probe is a route your application exposes **in development only**. After
each scenario, zatura asks it what really happened.

```
GET /orders/{reference}   ->   { "status": "paid", "creditCount": 1 }
```

- `{reference}` is replaced by the order reference zatura generated.
- `status` is your order status (`"pending"`, `"paid"`, anything you use).
- `creditCount` is **how many times the order was credited**. Count credits
  (ledger entries, balance updates), do not derive it from a `paid` boolean: a
  server that credits twice but stores `paid: true` would look correct.
- It must answer `2xx` even for an order that is still `pending`.
- It must answer `404` when `NODE_ENV === 'production'`.

Ready-to-copy versions: [Express](probe-express.md) and
[NestJS](probe-nestjs.md).

Then tell zatura where it is:

```json
{
  "provider": "fedapay",
  "target": "http://localhost:3000/webhooks/fedapay",
  "probe": "http://localhost:3000/orders/{reference}"
}
```

Save that as `zatura.config.json` at the root of your project and run:

```bash
npx zatura test
```

If your API has a global prefix (`/api/v1/...`), include it in both URLs.

### Which order does zatura pay?

Each scenario uses its own reference, like `zatura_duplicate_8421093`, sent as
the order reference in the webhook. If your handler looks the order up by that
reference and finds nothing, it will usually answer 2xx and do nothing, and the
scenario cannot pass. In that case go to level 3.

## Level 3 : queue-backed or strict applications

Two situations break the simple model.

### The application credits a moment later

Many apps answer the webhook first and credit from a queue or a background job.
zatura would read the probe too early and report a false failure.

Tell it to wait:

```json
{ "probeWaitMs": 4000 }
```

or `ZATURA_PROBE_WAIT_MS=4000`, or `--probe-wait 4000`.

How the wait works:

- As soon as a credit appears and stops changing, zatura returns.
- When there is **no** credit, zatura waits the whole delay before trusting it,
  so that a credit arriving late still fails the "0 credit" scenarios.

The price is up to `probeWaitMs` for each scenario that expects no credit
(`declined`, `bad-signature`, `stale-signature`, `malformed-body`,
`bad-content-type` and `amount-mismatch`), so keep the delay small. A full run takes roughly 30
seconds with 4000 ms.

The `late` scenario really waits `lateDelayMs` (5 s by default). Use
`--late-delay 500` while iterating.

### The application only credits orders it already knows

If your handler looks up the order and the payment first, zatura has to create
that order. Give it a second dev-only route:

```json
{ "setup": "http://localhost:3000/dev/zatura/prepare" }
```

Before **each** scenario, zatura calls it with:

```
POST /dev/zatura/prepare
{
  "reference": "zatura_duplicate_8421093",
  "amount": 5000,
  "currency": "XOF",
  "settlement": { "status": "paid", "amount": 5000 }
}
```

Any `2xx` means "ready". Anything else makes the scenario `unverified` (nothing
was tested), never `failed`.

`settlement` is what your payment aggregator should answer **if your server asks
it** before crediting (the safe design: never trust the webhook alone). It
changes with the scenario:

| `status` | Sent by | Meaning |
| --- | --- | --- |
| `paid` | most scenarios | the aggregator confirms the full amount |
| `paid`, lower `amount` | `amount-mismatch` | the customer really paid less |
| `declined` | `declined` | the aggregator reports a refusal |
| `unpaid` | `bad-signature`, `stale-signature`, `malformed-body`, `bad-content-type` | the payment never happened: the request is a forgery |

If your server trusts the webhook body without asking anyone, ignore
`settlement` and only create the order.

A minimal Express version:

```ts
app.post('/dev/zatura/prepare', express.json(), async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    res.status(404).end();
    return;
  }

  const { reference, amount, currency, settlement } = req.body;

  // Your own code: create the order with this exact reference...
  await orders.create({ reference, amount, currency });
  // ...and, if you have a sandbox or a mock aggregator, set what it will say.
  await mockAggregator.set(reference, settlement); // { status, amount }

  res.status(201).json({ prepared: true });
});
```

For NestJS, use a controller registered only outside production, as in the
[probe guide](probe-nestjs.md).

Two practical rules:

- **Every dev route needs two guards**: not registered in production, and a
  `404` if it is reached anyway. An opt-in environment variable on top
  (for example `ZATURA_DEV_ROUTES=true`, refused by your config validation in
  production) is cheap and removes any doubt.
- **If your app verifies signatures against an aggregator mock**, make sure the
  mock accepts the real provider signature format. Otherwise zatura's requests
  will all be rejected before reaching your logic. See the next section.

### When your local environment uses a mock aggregator

Most servers verify the real provider signature with the webhook secret, and
need nothing special: put that secret in `ZATURA_SECRET` and go.

Some projects, however, replace the aggregator with a **local mock** that signs
and verifies webhooks in its own format (a custom header, for example). zatura
sends the real provider signature, so such a server answers `401` to every
request and the whole report fails.

The fix lives in **your** application, never in zatura: let the mock accept the
real signature format, **in development only**.

For example, the application used to validate zatura has a switch that selects
the format the mock accepts:

```
MOCK_WEBHOOK_FORMAT=fedapay   # mock: its own header | fedapay: the real FedaPay signature
```

The name is only an example: choose your own. Two rules make it safe:

- the switch must default to your normal mock behaviour, and be refused by your
  configuration validation in production;
- the secret is still the one your server uses to verify (for FedaPay, the
  **webhook secret** `wh_…`, not the API key), exported as `ZATURA_SECRET`.

If your server checks the real signature already, ignore this section.

### Putting it together

```json
{
  "provider": "fedapay",
  "target": "http://localhost:3000/webhooks/payments/fedapay",
  "probe": "http://localhost:3000/dev/zatura/orders/{reference}",
  "setup": "http://localhost:3000/dev/zatura/prepare",
  "probeWaitMs": 4000,
  "lateDelayMs": 500
}
```

```bash
npx zatura test
```

Remember that a queue-backed app also needs its **worker running**. Without it
nothing is ever credited, and every positive scenario fails.

## Reading the report

```
PASS  success            514 ms  2xx in 29 ms, order paid, 1 credit
FAIL  duplicate           10 ms  expected exactly 1 credit after 3 deliveries, got 3
UNVR  late               12 ms  payment accepted after the delay, but the probe is not configured
SKIP  stale-signature      1 ms  paystack signs the body without a timestamp
```

| Verdict | Meaning |
| --- | --- |
| `PASS` | the server did the right thing, and zatura saw it |
| `FAIL` | the server did the wrong thing: this is a bug to fix |
| `UNVR` (unverified) | zatura could not tell (no probe, probe error, setup failed) |
| `SKIP` | the scenario does not apply to this provider |

Exit codes: `0` everything passed, `1` at least one failure, `2` nothing could
be verified (configuration error, unreachable server, or only `unverified`).

### What each failure usually means

| Scenario | If it fails, your server probably… |
| --- | --- |
| `duplicate`, `concurrent-duplicate` | credits again on a repeated event: add idempotency (unique event or transaction id), enforced by the database, not by a check in memory |
| `concurrent-approve-decline` | has a race between reading and writing the order state: lock the row or use a unique constraint |
| `concurrent-multi-orders` | mixes up orders handled at the same time |
| `retry-after-5xx` | loses or doubles a credit when the provider retries |
| `bad-signature`, `stale-signature` | does not verify the signature, or accepts old ones: check the raw body and a time window |
| `amount-mismatch` | credits the amount from the webhook instead of the amount of the order or of the aggregator |
| `late` | forgets a payment that arrives after your cancellation delay |
| `out-of-order` | lets an older "declined" overwrite a newer "approved" |
| `malformed-body`, `oversized-body` | answers 5xx to a bad request instead of 4xx |
| `bad-content-type` | crashes when the body is not parsed as JSON |

A 5xx on a client mistake is a bug even when no money moves: error trackers fill
up and providers retry.

## Running it in CI

```bash
# start your server (and worker) in the background, wait for it, then:
ZATURA_SECRET=ci_webhook_secret npx zatura test --json > zatura-report.json
```

`--json` prints a machine-readable report, and the exit code fails the job on
any failure. If you run zatura in CI, start the database and the worker too, and
give the job the same webhook secret the server uses.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `server unreachable` | the server is not running, or the port or path is wrong |
| `environment variable ZATURA_SECRET is not set` | export the secret in the same shell |
| `refusing non-local target` | the URL is not localhost: use `--allow-remote` only on a server you own |
| every scenario `FAIL` with 401 | zatura and your server use different secrets, or your server (or its local mock aggregator) expects another signature format: see [When your local environment uses a mock aggregator](#when-your-local-environment-uses-a-mock-aggregator) |
| every positive scenario fails, `creditCount` stays 0 | the worker is not running, the order does not exist (level 3), or `probeWaitMs` is too short |
| `UNVR … probe answered 404 for "…"` | the probe does not return pending orders, or the URL is wrong (check the global prefix) |
| `UNVR … probe payload must be { status: string, creditCount: number }` | the probe returns another shape |
| `UNVR … order setup failed, scenario not run` | the setup route answered non-2xx: read its log |
| `success` passes but `duplicate` fails with 3 credits | missing idempotency, see the table above |
| Paystack `declined` and `out-of-order` are `SKIP` | expected: Paystack sends no webhook for a declined card |
| a 401 although the signature looks right | your server verifies a parsed body instead of the **raw** bytes |

## Safety checklist

- [ ] zatura points at a server you own, locally or in a throwaway environment.
- [ ] The probe and setup routes answer `404` in production, and are not even
      registered there.
- [ ] They return no customer data: only the status and the credit count.
- [ ] They are not exposed through a public tunnel beyond the time of a test.
- [ ] The webhook secret is an environment variable, not a committed file.
- [ ] `zatura test` is part of your checks, but the provider's own sandbox still
      gets a final manual run: a simulator reproduces documentation, not real
      behaviour.
