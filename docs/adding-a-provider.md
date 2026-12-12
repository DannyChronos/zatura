# Adding a provider

A provider knows how to turn a payment event into a signed HTTP request. Adding
one must not touch `src/domain/`, `src/application/` or `src/scenarios/`:
everything goes through the adapter contract.

FedaPay is the reference implementation. Read `src/providers/fedapay/` before
writing yours.

## Before writing code

1. Create a sandbox account with the provider.
2. Point their webhook at a receiver you control (see
   `examples/express-server/`), then trigger **one event per status** you plan
   to support.
3. Keep, for each notification, the raw body, the exact signature header and its
   value. Anonymise every personal or account-specific value before committing
   it as a fixture.

A simulator that guesses the payload shape is worse than no simulator: it will
report failures that do not exist in production.

## The contract

```ts
export interface ProviderAdapter {
  readonly name: string;
  readonly events: Readonly<Record<string, PaymentStatus>>;
  readonly signatureHeader: string;
  readonly statuses: readonly PaymentStatus[];
  readonly currencies: readonly string[];
  readonly signerIncludesTimestamp: boolean;
  build(event: PaymentEvent, secret: string, signedAt: Date): WebhookRequest;
}
```

- `name` is what `provider` refers to in `zatura.config.json`.
- `events` maps provider event names (`transaction.approved`,
  `charge.success`, …) to the three internal statuses: `approved`, `declined`,
  `canceled`. `zatura send <event>` and `zatura list` read this map.
- `signatureHeader` is the precise HTTP header name. The `bad-signature`
  scenario forges this header, so it must be exact.
- `statuses` lists the statuses the provider actually notifies. A provider that
  never notifies declines (Paystack) makes `declined` and `out-of-order`
  `skipped` instead of failing them.
- `currencies` lists the ISO codes the adapter can render. The CLI rejects any
  other currency with exit code 2, before sending a malformed payload.
- `signerIncludesTimestamp` is `true` when the signature covers a timestamp
  (FedaPay) and `false` when it is a plain HMAC of the body (Paystack's
  `X-Paystack-Signature`). When `false`, zatura reports `stale-signature` as
  `skipped`: an old signature is still valid, so the scenario proves nothing.
- `build` serialises the body **once** and signs that exact string. Never
  `JSON.stringify` again after signing.

`WebhookRequest` is `{ headers: Record<string, string>; body: string }`.

## Files

```
src/providers/<name>/
├── signer.ts          # pure function: body + secret + date -> header value
├── adapter.ts         # exports the ProviderAdapter
└── fixtures/          # anonymised real notifications, one per status
```

Keep the signing function separate: it is the only piece the contract test
needs to exercise directly.

## Two constraints that are easy to miss

- **`entity.id` may have to be numeric.** The FedaPay adapter casts
  `event.id` with `Number()` and throws when it is not a safe integer, because
  the real payload sends a number. If your provider sends a string id, keep it
  as a string.
- **The order reference has to land somewhere the integration reads.** FedaPay
  puts zatura's reference in `entity.merchant_reference`; `entity.reference`
  stays the provider's own identifier. Choose the equivalent field and document
  it in the fixture.

## Currency and subunits

`PaymentEvent.amount` is always in **major units** (5000 = 5000 XOF). Converting
to the provider's subunit is the adapter's job, because the rule is not uniform:

- FedaPay sends whole FCFA.
- Paystack requires `amount × 100` **even for XOF**, which has no subunit.

Document the rule in the adapter and assert it in the contract test, otherwise
every amount check in the user's server will be off by a factor of 100.

## Register it

In `src/cli/assemble.ts`:

```ts
registry.addProvider(fedapay);
registry.addProvider(yourProvider);
```

That is the only wiring. Scenarios, reporters and CLI commands do not change:
they read `events` and `signatureHeader` from whatever provider is configured.

## Contract test

`tests/contract/<name>.test.ts` has four jobs:

1. Sign a request with zatura, then verify it with the provider's **official
   SDK**. If the SDK rejects it, the adapter is wrong.
2. Flip one byte of the body and assert the SDK now rejects it.
3. Flatten the keys of your generated body and of the fixture, and assert that
   you invented no key the provider does not send.
4. Assert that every key an integration needs is present.

Beware the SDK's clock: FedaPay rejects signatures older than 300 seconds, so
sign with `new Date()` in that test, never with a frozen date.

## Conformance

`tests/contract/conformance.test.ts` runs a generic suite against every adapter
registered there. Adding your adapter to that list is what proves the contract
holds; the suite is provider-agnostic:

- it declares a name, at least one event and one currency;
- every event maps to a status the adapter claims to notify;
- it emits the signature header it advertises;
- the same input produces the same body and headers;
- changing the body changes the signature;
- it refuses a currency it did not declare;
- its body parses as JSON.

## Adding a status

`PaymentStatus` is `approved | declined | canceled`. A provider may notify a
status the others do not, such as a refund. Adding one is a domain change, not
an adapter-local one:

1. add it to `STATUSES` in `src/domain/event.ts`, so the validation accepts it;
2. map the provider event name in each adapter that supports it, and leave it out
   of `events` in the others;
3. scenarios that need it must check `adapter.statuses` and return `skipped`
   when it is absent, exactly like `declined` does for Paystack;
4. define the probe semantics **before** writing the scenario. A refund means
   `status: "refunded"` and, most likely, a `creditCount` that decreases or a
   separate ledger entry. If the probe cannot express it, the scenario cannot
   assert anything.

Do not invent the payload either: capture a real refund notification from the
sandbox first, then write the fixture. A refund event is usually a different
resource from a charge, not the same body with another status.

## Checklist

- [ ] `npm run check` passes
- [ ] a fixture per supported status, captured from a real notification, anonymised
- [ ] the official SDK — or an independent implementation when there is none —
      accepts zatura's signature
- [ ] the body is rejected when a byte changes
- [ ] no invented key compared to the fixture
- [ ] `zatura list` shows the provider and its events
- [ ] `zatura test` passes every applicable scenario against
      `examples/express-server/fixed.ts`, and fails at least four against
      `examples/express-server/vulnerable.ts`
