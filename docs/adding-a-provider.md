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

## Checklist

- [ ] `npm run check` passes
- [ ] a fixture per supported status, captured from a real notification, anonymised
- [ ] the official SDK accepts zatura's signature
- [ ] the body is rejected when a byte changes
- [ ] no invented key compared to the fixture
- [ ] `zatura list` shows the provider and its events
- [ ] `zatura test` passes all eight scenarios against
      `examples/express-server/fixed.ts`, and fails at least four against
      `examples/express-server/vulnerable.ts`
