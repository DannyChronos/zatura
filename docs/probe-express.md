# Wiring the zatura probe — Express

zatura sends webhooks, but a `200 OK` only proves your server answered. To know
whether the order was credited once, twice, or not at all, zatura reads a probe
route that your application exposes **in development only**.

```
GET /orders/:reference  ->  { "status": "paid", "creditCount": 1 }
```

## The snippet

`examples/express-server/probe.ts` is the reference implementation. Copy it into
your project:

```ts
import { Router } from 'express';

export interface ProbeState {
  readonly status: string;
  readonly creditCount: number;
}

export type ResolveOrder = (reference: string) => ProbeState;

export function createProbeRouter(resolve: ResolveOrder): Router {
  const router = Router();

  router.get('/orders/:reference', (req, res) => {
    if (process.env.NODE_ENV === 'production') {
      res.status(404).json({ error: 'not found' });
      return;
    }

    res.json(resolve(req.params.reference));
  });

  return router;
}
```

## Mounting it

```ts
import { createProbeRouter } from './probe';

app.use(
  createProbeRouter((reference) => {
    const order = orders.findByReference(reference);
    return {
      status: order.status,          // "pending" | "paid" | ...
      creditCount: order.creditCount, // how many times you credited it
    };
  }),
);
```

Expose the two fields your payment handler actually writes. If you store a
`paidAt` timestamp instead of a counter, derive `creditCount` from your ledger —
the point is to count credits, not to mirror your schema.

## Configuration

```json
{
  "provider": "fedapay",
  "target": "http://localhost:3000/webhooks/fedapay",
  "secretEnv": "ZATURA_SECRET",
  "probe": "http://localhost:3000/orders/{reference}"
}
```

zatura replaces `{reference}` with the order reference it generated. Without a
probe, every state check is reported as `unverified` and `zatura test` exits
with 2 — never with a green report.

## Transport details

- zatura never follows redirects. A `3xx` answer is reported as-is, and the
  scenarios that expect a 2xx treat it as a failure.
- The preflight only checks reachability: any HTTP answer, including `404` or
  `405`, proves the server is up. Only a transport error (connection refused,
  timeout) produces exit code 2.
- The probe must answer a **2xx** whose JSON body matches
  `{ "status": string, "creditCount": number }`. A non-2xx, a non-JSON body or a
  missing field makes the scenario `unverified`, never `passed`.
- The probe request is a plain `GET`, with the same timeout as the webhooks.

## Security

The route returns order state without authentication. Three rules:

1. It must answer `404` when `NODE_ENV === 'production'`, exactly like the
   snippet above.
2. It must never return customer data, only the status and the credit count.
3. It must not be exposed through a public tunnel beyond the time of a test.

If you cannot modify the application, run zatura without a probe. You will still
see signature, status-code and timing failures; you will not see double credits.
