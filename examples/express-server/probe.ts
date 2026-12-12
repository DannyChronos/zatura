/**
 * Reusable zatura probe for Express.
 *
 * Copy this file into your application (or import it from the examples) and
 * mount it in development only. It exposes the state zatura reads after each
 * scenario:
 *
 *   GET /orders/:reference  ->  { "status": "paid", "creditCount": 1 }
 *
 * It refuses to answer when NODE_ENV is "production", because the route leaks
 * order state without authentication.
 */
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
