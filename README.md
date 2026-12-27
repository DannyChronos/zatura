# zatura

Your server answers `200 OK` to a payment. Did it credit the order **once**?

zatura sends your payment webhook signed notifications that are duplicated,
forged, late, simultaneous or malformed, then reads your application's state to
prove what happened. If your code gets fooled, you find out before production.

![zatura run against a vulnerable server (8 of 15 scenarios fail), then against the fixed one (15 pass)](docs/demo.gif)

It plays the payment provider (FedaPay and Paystack today) against a server
**you own**, and checks what the server actually did: verify the signature,
credit the order once, reject forged and stale events, refuse a wrong amount,
and never lose a late payment.

```console
$ npx @dannychronos/zatura test
zatura — fedapay -> http://localhost:3000/webhooks/fedapay

PASS  success              3 ms  2xx in 2 ms, order paid, 1 credit
PASS  declined             3 ms  2xx in 1 ms, order left unpaid
PASS  duplicate            4 ms  3 deliveries, 1 credit
PASS  concurrent-duplicate    13 ms  10 parallel deliveries, 1 credit
PASS  concurrent-approve-decline     8 ms  3 rounds, 1 credit, status "paid"
PASS  concurrent-multi-orders    17 ms  10 orders in parallel, 1 credit each
PASS  retry-after-5xx      6 ms  first 200, retry 200, 1 credit
PASS  malformed-body       4 ms  answered 401, 0 credit
PASS  bad-content-type     4 ms  rejected with 415, 0 credit
PASS  oversized-body       6 ms  answered 413 to a 200000 byte payload, no crash
PASS  bad-signature        5 ms  rejected with 401, 0 credit
PASS  stale-signature      3 ms  rejected with 401, 0 credit
PASS  late                 4 ms  paid after 0 ms, 1 credit
PASS  out-of-order         3 ms  approval survived the late older decline
PASS  amount-mismatch      3 ms  lower amount 4000 refused, 0 credit

PASSED in 86 ms (15 scenarios)
```

New to zatura? Start with [`docs/integrating.md`](https://github.com/DannyChronos/zatura/blob/main/docs/integrating.md): it goes
from a zero-change smoke test to a full report on your own project.

> **Only run zatura against systems you own.** Its whole purpose is to send
> adversarial traffic. Using it against someone else's server is abuse.
> The target defaults to localhost; anything else requires `--allow-remote`.
> How to report a vulnerability: [`SECURITY.md`](https://github.com/DannyChronos/zatura/blob/main/SECURITY.md).

## Install

```bash
npm install --save-dev @dannychronos/zatura
```

The package is scoped, but the command it installs is simply `zatura`: once
the package is in your project, `npx zatura test` runs the local copy. To try it
without installing, use the full name:

```bash
npx @dannychronos/zatura test
```

Do not run `npx zatura` without installing first: npm would look for an
unrelated, unscoped package of that name.

Node.js 20 or 22, ESM only.

## Providers

| Provider | Signature header | Signed payload | Events | Statuses notified | Currencies |
| --- | --- | --- | --- | --- | --- |
| **FedaPay** | `X-FEDAPAY-SIGNATURE` | `HMAC-SHA256("t.body")`, 300 s replay window | `transaction.approved`, `transaction.declined`, `transaction.canceled` | approved, declined, canceled | XOF |
| **Paystack** | `X-Paystack-Signature` (legacy) | `HMAC-SHA512(body)`, no timestamp | `charge.success` | approved only | NGN, GHS, ZAR, KES, USD, XOF |

What those columns mean in practice. Payload shapes and signatures were captured
from the real FedaPay and Paystack sandboxes:

- **FedaPay runs all 15 scenarios.**
- **Paystack runs 11 and reports 4 as `skipped`**: `declined`, `out-of-order`
  and `concurrent-approve-decline` because Paystack does not notify card
  declines, and `stale-signature` because the legacy header carries no
  timestamp. The reasons are printed in the report, never hidden.

Adding a third provider is one folder plus an entry in
[`tests/contract/conformance.test.ts`](https://github.com/DannyChronos/zatura/blob/main/tests/contract/conformance.test.ts):
see [docs/adding-a-provider.md](https://github.com/DannyChronos/zatura/blob/main/docs/adding-a-provider.md).
CinetPay is next, pending a test account. Refunds (`refunded`) are not
implemented yet.

## Quick start

**1. Describe your target** in `zatura.config.json`:

```json
{
  "provider": "fedapay",
  "target": "http://localhost:3000/webhooks/fedapay",
  "secretEnv": "ZATURA_SECRET",
  "timeoutMs": 5000,
  "probe": "http://localhost:3000/orders/{reference}"
}
```

**2. Export the webhook secret.** It never goes in the file, and it is never
printed:

```bash
export ZATURA_SECRET=wh_sandbox_your_endpoint_secret
```

Paystack has no endpoint secret in the sandbox: use its secret key instead
(`sk_test_…`), because that is what signs the legacy header.

**3. Run the suite:**

```bash
npx zatura test
```

Exit code `0` means every scenario passed, `1` means at least one failed, `2`
means nothing could be verified.

## A 200 response proves nothing

A server can answer `200 OK` and still credit a customer twice. zatura therefore
reads your application state through a **probe**: a route your app exposes in
development only.

```
GET /orders/{reference}  ->  { "status": "paid", "creditCount": 1 }
```

`{reference}` is replaced by the order reference zatura generated. Any HTTP
status is accepted as "reachable", but the body must match that shape.

Without a probe, state checks are reported as `unverified`, never as `passed`,
and `zatura test` exits with `2`.

See [`docs/integrating.md`](https://github.com/DannyChronos/zatura/blob/main/docs/integrating.md) for the full walkthrough.

Ready-to-copy probes: [`docs/probe-express.md`](https://github.com/DannyChronos/zatura/blob/main/docs/probe-express.md) and
[`docs/probe-nestjs.md`](https://github.com/DannyChronos/zatura/blob/main/docs/probe-nestjs.md).

### Same code, same target, two verdicts

Both example servers answer `200 OK` on a normal payment. The difference only
appears when the notification is duplicated, forged or under-priced.

Against `examples/express-server/vulnerable.ts`:

```
FAIL  duplicate            expected exactly 1 credit after 3 deliveries, got 3
FAIL  concurrent-duplicate expected exactly 1 credit after 10 parallel deliveries, got 10
FAIL  bad-signature        expected a 4xx status for a forged signature, got 200
FAIL  amount-mismatch      order was credited 1 time(s) for 4000 instead of 5000

FAILED in 109 ms (15 scenarios)
```

Against `examples/express-server/fixed.ts`:

```
PASS  duplicate            3 deliveries, 1 credit
PASS  concurrent-duplicate 10 parallel deliveries, 1 credit
PASS  bad-signature        rejected with 401, 0 credit
PASS  amount-mismatch      lower amount 4000 refused, 0 credit

PASSED in 121 ms (15 scenarios)
```

`npm run demo` reproduces both reports, in that order, on your machine.

### Servers that credit later, or only know existing orders

Many real applications answer the webhook first and credit from a queue a
moment later, and only credit an order that already exists. Two options cover
both cases.

**`probeWaitMs`** polls the probe for up to that many milliseconds. A state with
credits is returned as soon as it stops changing. A state with no credit is
only trusted after the whole delay, so a credit that lands late still fails the
"0 credit" scenarios. The price is up to `probeWaitMs` per scenario that
expects no credit, so keep it small (a few seconds).

**`setup`** is a URL zatura calls with
`POST { reference, amount, currency, settlement }` before each scenario, so your
application can create the order and, in development, set its aggregator mock.
`settlement` is `{ status: "paid" | "unpaid" | "declined", amount }`: what the
aggregator should answer for this scenario. A forged webhook announces a payment
that never happened (`unpaid`); `declined` announces a refusal; `amount-mismatch`
announces a payment for the lower amount. If the call
fails, the scenario is reported `unverified`, never `failed`: nothing was
tested. Like the probe, it must be a development-only route.

```json
{
  "target": "http://localhost:3000/webhooks/payments/fedapay",
  "probe": "http://localhost:3000/dev/zatura/orders/{reference}",
  "setup": "http://localhost:3000/dev/zatura/prepare",
  "probeWaitMs": 3000
}
```

## Scenarios

| id | What it sends | What a correct server does |
| --- | --- | --- |
| `success` | one approved payment | 2xx, order paid, 1 credit |
| `declined` | one declined payment | 2xx, 0 credit |
| `duplicate` | the same event 3 times, 2 in parallel | 1 credit only |
| `concurrent-duplicate` | the same event N times, all in parallel | 1 credit, no 5xx |
| `concurrent-approve-decline` | approval and decline racing, 3 rounds | never 2 credits |
| `concurrent-multi-orders` | N distinct orders in parallel | 1 credit each, no cross-contamination |
| `retry-after-5xx` | the same delivery sent twice | 1 credit, not lost, not doubled |
| `bad-signature` | valid body, forged signature | 4xx, 0 credit |
| `stale-signature` | valid signature, one hour old | 4xx, 0 credit |
| `late` | an approval after the cancellation delay | order paid or flagged, never lost |
| `out-of-order` | an older decline arriving after the approval | order stays paid |
| `amount-mismatch` | lower amount, correctly signed | 0 credit |
| `malformed-body` | truncated JSON | rejected, no crash |
| `bad-content-type` | JSON body sent as `text/plain` | refused, or credited once |
| `oversized-body` | 200 KB payload | refused or accepted, never a crash |

## Commands

```bash
zatura list                        # providers, events and scenarios
zatura send transaction.approved    # send one signed event
zatura test                         # run every scenario
zatura test --json                  # machine-readable report
```

`send` options: `--amount <number>` (default 5000), `--reference <value>`
(default `order_zatura`), `--provider <name>`, `--config <path>`,
`--target <url>`, `--timeout <ms>`, `--allow-remote`, `--json`.

`test` options: the same, plus `--late-delay <ms>`, `--probe-wait <ms>` and `--concurrency <n>`
(number of parallel deliveries, default 10).

`late` really waits `lateDelayMs` (5 seconds by default): it is the only slow
scenario. Use `--late-delay 0` in a demo or a smoke test.

`send` exits `0` on a 2xx answer, `1` on any other status, `2` on a
configuration error or an unreachable server.

## Configuration

Resolution order: **CLI option, then environment variable, then the file**.

| File key | Environment | Default |
| --- | --- | --- |
| `provider` | `ZATURA_PROVIDER` | `fedapay` |
| `target` | `ZATURA_TARGET` | — (required) |
| `currency` | `ZATURA_CURRENCY` | `XOF` |
| `secretEnv` | `ZATURA_SECRET_ENV` | `ZATURA_SECRET` |
| `timeoutMs` | `ZATURA_TIMEOUT_MS` | `5000` |
| `probe` | `ZATURA_PROBE` | none |
| `lateDelayMs` | `ZATURA_LATE_DELAY_MS` | `5000` |
| `probeWaitMs` | `ZATURA_PROBE_WAIT_MS` | `0` (read once) |
| `probePollMs` | `ZATURA_PROBE_POLL_MS` | `100` |
| `setup` | `ZATURA_SETUP` | none |

`secretEnv` names the variable that holds the webhook secret. `allowRemote` can
only come from the command line, so a committed config file cannot silently
unlock remote targets.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | every executed scenario passed |
| 1 | at least one scenario failed |
| 2 | configuration error, unreachable server, or nothing could be verified |

`skipped` scenarios never fail a suite: they report what the provider cannot
do. A run where *every* scenario was skipped exits with 2, because nothing was
proven.

## Example servers

`examples/express-server/` contains small Express apps used by the test suite:

- `vulnerable.ts` accepts anything, never checks the signature, never dedupes
  and never compares amounts. zatura must fail at least four scenarios on it.
- `fixed.ts` verifies the signature, dedupes by transaction, checks the amount
  and confirms with the provider. zatura must pass every applicable scenario.
- `racy.ts` verifies the signature and the amount, but reads the order, waits,
  then writes. It looks correct under sequential traffic and loses updates
  under parallel traffic: `concurrent-duplicate` must catch it.
- The `*-paystack.ts` variants do the same for Paystack's legacy signature.

```bash
npx tsx examples/express-server/fixed.ts
ZATURA_SECRET=wh_dev_secret \
ZATURA_PROBE='http://127.0.0.1:3000/orders/{reference}' \
npx zatura test --target http://127.0.0.1:3000/webhooks/fedapay --late-delay 500
```

## Limitations

- A simulator reproduces a provider's *documentation*, not its real behaviour.
  Keep running the provider's own sandbox for the final check.
- Request bodies are captured from real sandbox notifications. The fixtures are
  anonymised, but the field names and types are the real ones.
- State that survives a restart is out of scope: zatura never restarts your
  server. If you persist credited transactions in a database, that database is
  not exercised across a deploy, a crash or a rollback.

### Paystack

Three limits, all measured against the sandbox rather than assumed:

- zatura emits the legacy `X-Paystack-Signature` (HMAC-SHA512 of the raw body).
  The newer `Paystack-Signature` needs a `whsec_` signing secret that the
  sandbox dashboard does not expose, so it cannot be reproduced yet. A server
  that verifies only the new header will see a 401 under zatura.
- Paystack does not send a webhook when a card is declined. Neither the hosted
  checkout nor the Charge API produced one, so `declined` is reported as
  `skipped` instead of failing your server.
- `out-of-order` depends on a decline, so it is skipped too. `stale-signature`
  is skipped because the legacy signature carries no timestamp.

## Development

```bash
npm install
npm run check     # lint, typecheck, tests, build
npm run demo      # vulnerable then fixed example, both reports
```

See `CONTRIBUTING.md` for the architecture rules and `docs/adding-a-provider.md`
to add a provider. `tests/contract/conformance.test.ts` checks every adapter
against the same contract. Releasing is documented in `docs/releasing.md`.

## License

MIT
