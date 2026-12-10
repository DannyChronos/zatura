import { z } from 'zod';

import type { ProbeState, StateProbe } from '../domain/ports.js';

const payloadSchema = z.object({
  status: z.string(),
  creditCount: z.number().int().min(0),
});

export function createHttpProbe(
  urlTemplate: string,
  timeoutMs: number,
): StateProbe {
  return {
    async read(reference: string): Promise<ProbeState> {
      const url = urlTemplate.replaceAll('{reference}', encodeURIComponent(reference));

      const response = await fetch(url, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        throw new Error(`probe answered ${response.status} for "${reference}"`);
      }

      const parsed = payloadSchema.safeParse(await response.json());
      if (!parsed.success) {
        throw new Error('probe payload must be { status: string, creditCount: number }');
      }

      return parsed.data;
    },
  };
}