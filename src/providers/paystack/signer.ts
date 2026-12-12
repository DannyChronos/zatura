import { createHmac } from 'node:crypto';

/**
 * Legacy Paystack scheme: hex HMAC-SHA512 of the raw body, keyed with the
 * secret key (sk_test_... / sk_live_...).
 *
 * Verified against six real sandbox deliveries in step 1.1. There is no
 * timestamp, so a replay window cannot be tested: the adapter declares
 * signerIncludesTimestamp: false.
 */
export function signPaystack(body: string, secret: string): string {
  return createHmac('sha512', secret).update(body).digest('hex');
}
