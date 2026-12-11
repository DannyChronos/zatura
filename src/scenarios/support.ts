import { createPaymentEvent } from '../domain/event.js';
import type { PaymentEvent, PaymentStatus } from '../domain/event.js';
import type { ProbeState } from '../domain/ports.js';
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

export async function deliver(
  context: ScenarioContext,
  request: WebhookRequest,
): Promise<Attempt> {
  const result = await context.sender.send(
    context.target,
    request,
    context.timeoutMs,
  );
  return { status: result.status, durationMs: result.durationMs };
}

export type ProbeOutcome =
  | { readonly kind: 'absent' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'state'; readonly state: ProbeState };

/** Never throws: a broken probe is "unknown", not "failed". */
export async function probeState(
  context: ScenarioContext,
): Promise<ProbeOutcome> {
  if (context.probe === null) return { kind: 'absent' };

  try {
    return { kind: 'state', state: await context.probe.read(context.reference) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { kind: 'error', message };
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
  return Promise.all(
    Array.from({ length: count }, () => deliver(context, request)),
  );
}