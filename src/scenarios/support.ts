import { createPaymentEvent } from '../domain/event.js';
import type { PaymentEvent, PaymentStatus } from '../domain/event.js';
import type { ProbeState, StateProbe } from '../domain/ports.js';
import type { ScenarioContext } from '../domain/scenario.js';
import type { WebhookRequest } from '../domain/webhook.js';

export interface EventOverrides {
  readonly id?: string;
  readonly reference?: string;
  readonly amount?: number;
  readonly occurredAt?: Date;
}

export function makeEvent(
  context: ScenarioContext,
  status: PaymentStatus,
  overrides: EventOverrides = {},
): PaymentEvent {
  return createPaymentEvent({
    id: overrides.id ?? context.ids.next(),
    reference: overrides.reference ?? context.reference,
    status,
    amount: overrides.amount ?? context.amount,
    currency: context.currency,
    occurredAt: overrides.occurredAt ?? context.clock.now(),
  });
}

export function build(
  context: ScenarioContext,
  event: PaymentEvent,
  signedAt: Date = context.clock.now(),
): WebhookRequest {
  return context.adapter.build(event, context.secret, signedAt);
}

export interface Attempt {
  readonly status: number;
  readonly durationMs: number;
}

export async function deliver(context: ScenarioContext, request: WebhookRequest): Promise<Attempt> {
  const result = await context.sender.send(context.target, request, context.timeoutMs);
  return { status: result.status, durationMs: result.durationMs };
}

export type ProbeOutcome =
  | { readonly kind: 'absent' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'state'; readonly state: ProbeState };

/** Identical reads in a row (after the first) before a credited state is trusted. */
const QUIET_READS = 2;

async function readOnce(probe: StateProbe, reference: string): Promise<ProbeOutcome> {
  try {
    return { kind: 'state', state: await probe.read(reference) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { kind: 'error', message };
  }
}

function sameState(a: ProbeState, b: ProbeState): boolean {
  return a.status === b.status && a.creditCount === b.creditCount;
}

/**
 * Reads the application state. Never throws: a broken probe is "unknown", not
 * "failed".
 *
 * With `probeWaitMs` at 0 the probe is read once. Otherwise it is polled for up
 * to `probeWaitMs`, because a queue-backed server credits after it answered. A
 * state with credits is returned as soon as it stops changing; a state with no
 * credit is only trusted once the whole delay has passed, so that a credit
 * arriving late still fails the "0 credit" scenarios.
 */
export async function probeState(
  context: ScenarioContext,
  reference: string = context.reference,
): Promise<ProbeOutcome> {
  const probe = context.probe;
  if (probe === null) return { kind: 'absent' };

  const deadline = context.clock.now().getTime() + context.probeWaitMs;
  let previous: ProbeState | null = null;
  let quietReads = 0;

  for (;;) {
    const outcome = await readOnce(probe, reference);

    if (outcome.kind === 'state') {
      quietReads = previous !== null && sameState(previous, outcome.state) ? quietReads + 1 : 0;
      previous = outcome.state;
      if (outcome.state.creditCount > 0 && quietReads >= QUIET_READS) return outcome;
    } else {
      previous = null;
      quietReads = 0;
    }

    if (context.clock.now().getTime() >= deadline) return outcome;
    await context.clock.sleep(context.probePollMs);
  }
}

export function is2xx(status: number): boolean {
  return status >= 200 && status <= 299;
}

export function is4xx(status: number): boolean {
  return status >= 400 && status <= 499;
}

/** Fires the same request `count` times concurrently. */
export async function deliverMany(
  context: ScenarioContext,
  request: WebhookRequest,
  count: number,
): Promise<Attempt[]> {
  return Promise.all(Array.from({ length: count }, () => deliver(context, request)));
}
