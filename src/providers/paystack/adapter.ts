import type { ProviderAdapter, WebhookRequest } from '../../domain/webhook.js';
import { signPaystack } from './signer.js';

const CURRENCIES = ['NGN', 'GHS', 'ZAR', 'KES', 'USD', 'XOF'] as const;

const AUTHORIZATION = {
  authorization_code: 'AUTH_demo0001',
  bin: '408408',
  last4: '4081',
  exp_month: '12',
  exp_year: '2030',
  channel: 'card',
  card_type: 'visa',
  bank: 'Test Bank',
  country_code: 'CI',
  brand: 'visa',
  reusable: true,
  signature: null,
  account_name: null,
  receiver_bank_account_number: null,
  receiver_bank: null,
} as const;

export const paystack: ProviderAdapter = {
  name: 'paystack',

  // Paystack lists charge.failed in its event catalogue, but neither the
  // hosted checkout nor the Charge API emitted it for a declined card in the
  // sandbox. Until a real capture exists, zatura does not simulate a decline.
  events: { 'charge.success': 'approved' },
  statuses: ['approved'],

  signatureHeader: 'X-Paystack-Signature',
  currencies: CURRENCIES,
  signerIncludesTimestamp: false,

  build(event, secret, _signedAt): WebhookRequest {
    const transactionId = Number(event.id);
    if (!Number.isSafeInteger(transactionId)) {
      throw new TypeError(`paystack needs a numeric event id, got "${event.id}"`);
    }
    if (!(CURRENCIES as readonly string[]).includes(event.currency)) {
      throw new TypeError(`paystack adapter does not support ${event.currency}`);
    }

    const paidAt = event.occurredAt;
    const createdAt = new Date(paidAt.getTime() - 30_000);

    // Paystack requires the amount multiplied by 100 for every currency,
    // including XOF, which has no subunit.
    const amount = event.amount * 100;

    const body = JSON.stringify({
      event: 'charge.success',
      data: {
        id: transactionId,
        domain: 'test',
        status: 'success',
        reference: event.reference,
        amount,
        message: null,
        gateway_response: 'Successful',
        paid_at: paidAt.toISOString(),
        created_at: createdAt.toISOString(),
        channel: 'card',
        currency: event.currency,
        ip_address: '203.0.113.7',
        metadata: { order_reference: event.reference },
        fees: null,
        fees_breakdown: null,
        fees_split: null,
        order_id: null,
        paidAt: paidAt.toISOString(),
        requested_amount: amount,
        plan: {},
        pos_transaction_data: null,
        source: {
          type: 'api',
          source: 'merchant_api',
          entry_point: 'transaction_initialize',
          identifier: null,
        },
        split: {},
        subaccount: {},
        log: null,
        customer: {
          id: 1001,
          first_name: 'Ada',
          last_name: 'Lovelace',
          email: 'buyer@example.com',
          customer_code: 'CUS_demo0001',
          phone: null,
          metadata: null,
          risk_action: 'default',
          international_format_phone: null,
        },
        authorization: AUTHORIZATION,
      },
    });

    return {
      headers: {
        'content-type': 'application/json',
        'X-Paystack-Signature': signPaystack(body, secret),
      },
      body,
    };
  },
};
