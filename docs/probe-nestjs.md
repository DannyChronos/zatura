# Wiring the zatura probe — NestJS

Same contract as the Express version: a development-only route that returns
what your payment handler actually wrote.

```
GET /orders/:reference  ->  { "status": "paid", "creditCount": 1 }
```

## Controller

```ts
// src/orders/orders-probe.controller.ts
import { Controller, Get, NotFoundException, Param } from '@nestjs/common';

import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersProbeController {
  constructor(private readonly orders: OrdersService) {}

  @Get(':reference')
  async read(@Param('reference') reference: string) {
    // The route leaks order state without authentication.
    if (process.env.NODE_ENV === 'production') {
      throw new NotFoundException();
    }

    const order = await this.orders.findByReference(reference);

    return {
      status: order.status,           // "pending" | "paid" | ...
      creditCount: order.creditCount, // how many times you credited it
    };
  }
}
```

`OrdersService.findByReference` must return the order even when it is still
`pending`: zatura reads the probe before any webhook too, and a `404` would be
reported as an unverified state.

## Registering it in development only

Do not rely on the `NODE_ENV` check alone. Register the controller only when
the application is not running in production:

```ts
// src/app.module.ts
import { Module } from '@nestjs/common';

import { OrdersModule } from './orders/orders.module';
import { OrdersProbeController } from './orders/orders-probe.controller';

const isProduction = process.env.NODE_ENV === 'production';

@Module({
  imports: [OrdersModule],
  controllers: isProduction ? [] : [OrdersProbeController],
})
export class AppModule {}
```

Two layers, like the Express snippet: the controller is absent in production,
and if someone mounts it anyway, the handler answers `404`.

## Configuration

```json
{
  "provider": "fedapay",
  "target": "http://localhost:3000/webhooks/fedapay",
  "secretEnv": "ZATURA_SECRET",
  "probe": "http://localhost:3000/orders/{reference}"
}
```

```
ZATURA_SECRET=wh_sandbox_... npx zatura test
```

If your API is behind a global prefix (`app.setGlobalPrefix('api')`), the probe
URL becomes `http://localhost:3000/api/orders/{reference}`.

## Common mistakes

- **Returning `{ paid: true }` instead of `{ status, creditCount }`.** The
  payload is validated; anything else becomes an unverified scenario.
- **Keeping the route in production "temporarily".** It exposes order state
  without authentication. The `404` guard is not optional.
- **Deriving `creditCount` from a boolean.** A server that credits twice but
  stores `paid: true` will look correct. Count the credits, or derive the count
  from your ledger entries.
