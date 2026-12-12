import { createHmac } from 'node:crypto';

/**
 * Builds the `X-FEDAPAY-SIGNATURE` header value.
 * Signed message is `${timestamp}.${body}` where body is the exact raw string.
 */
export function signFedaPay(body: string, secret: string, signedAt: Date): string {
  const t = Math.floor(signedAt.getTime() / 1000);
  const s = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  return `t=${t},s=${s}`;
}
