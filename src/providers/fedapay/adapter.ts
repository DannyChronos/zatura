import type { PaymentStatus } from '../../domain/event.js';
import type { ProviderAdapter, WebhookRequest } from '../../domain/webhook.js';
import { signFedaPay } from './signer.js';

const EVENT_NAMES: Record<PaymentStatus, string> = {
  approved: 'transaction.approved',
  declined: 'transaction.declined',
  canceled: 'transaction.canceled',
};

const EVENTS: Readonly<Record<string, PaymentStatus>> = {
  'transaction.approved': 'approved',
  'transaction.declined': 'declined',
  'transaction.canceled': 'canceled',
};

const ACCOUNT_ID = 9001;
const CUSTOMER_ID = 1001;
const PAYMENT_METHOD_ID = 200;
const BALANCE_ID = 5001;

function iso(date: Date): string {
  return date.toISOString();
}

function statusTimestamps(status: PaymentStatus, at: Date) {
  return {
    approved_at: status === 'approved' ? iso(at) : null,
    declined_at: status === 'declined' ? iso(at) : null,
    canceled_at: status === 'canceled' ? iso(at) : null,
  };
}

export const fedapay: ProviderAdapter = {
  name: 'fedapay',
  events: EVENTS,
  signatureHeader: 'X-FEDAPAY-SIGNATURE',
  statuses: ['approved', 'declined', 'canceled'],
  currencies: ['XOF'],
  signerIncludesTimestamp: true,

  build(event, secret, signedAt): WebhookRequest {

    if (event.currency !== 'XOF') {
      throw new TypeError(`fedapay adapter supports XOF only, got "${event.currency}"`);
    }
    const transactionId = Number(event.id);
    if (!Number.isSafeInteger(transactionId)) {
      throw new TypeError(
        `fedapay needs a numeric event id, got "${event.id}"`,
      );
    }

    const occurredAt = event.occurredAt;
    const createdAt = new Date(occurredAt.getTime() - 30_000);
    // approved/declined always carry a payment method in the real payloads we
    // captured; `canceled` does not, so we do not invent one for it.
    const paid =
      event.status === 'approved' || event.status === 'declined';

    // Shape copied from fixtures/transaction.approved.json. The contract test
    // rejects any key FedaPay does not send, so do not invent fields here.
    const body = JSON.stringify({
      name: EVENT_NAMES[event.status],
      object: 'transaction',
      entity: {
        klass: 'v1/transaction',
        id: transactionId,
        reference: `trx_zatura_${event.id}`,
        amount: event.amount,
        description: 'zatura test notification',
        callback_url: null,
        status: event.status,
        customer_id: CUSTOMER_ID,
        currency_id: 1,
        mode: 'momo_test',
        operation: 'payment',
        metadata: {},
        commission: '0.04',
        fees: 0,
        fixed_commission: 0,
        amount_transferred: event.status === 'approved' ? event.amount : null,
        created_at: iso(createdAt),
        updated_at: iso(occurredAt),
        ...statusTimestamps(event.status, occurredAt),
        refunded_at: null,
        transferred_at: null,
        deleted_at: null,
        last_error_code: null,
        custom_metadata: null,
        amount_debited: null,
        receipt_url: null,
        payment_method_id: paid ? PAYMENT_METHOD_ID : null,
        sub_accounts_commissions: null,
        transaction_key: null,
        merchant_reference: event.reference,
        account_id: ACCOUNT_ID,
        balance_id: paid ? BALANCE_ID : null,
        payment_token: null,
        payment_url: null,
        flags: [],
        to_be_transferred_at: null,
        customer: {
          klass: 'v1/customer',
          id: CUSTOMER_ID,
          firstname: 'Ada',
          lastname: 'Lovelace',
          full_name: 'Ada Lovelace',
          email: 'buyer@example.com',
          account_id: ACCOUNT_ID,
          phone_number_id: null,
          metadata: {},
          custom_metadata: null,
          created_at: iso(createdAt),
          updated_at: iso(createdAt),
          deleted_at: null,
        },
        currency: {
          klass: 'v1/currency',
          id: 1,
          name: 'FCFA',
          iso: event.currency,
          code: 952,
          prefix: null,
          suffix: 'CFA',
          div: 1,
          default: true,
        },
        payment_method: paid
          ? {
              klass: 'v1/payment_method',
              id: PAYMENT_METHOD_ID,
              brand: 'momo_test',
              country: 'BJ',
              number: '22900000000',
              method: 'phone',
              deleted_at: null,
              created_at: iso(occurredAt),
              updated_at: iso(occurredAt),
            }
          : null,
        balance: paid
          ? {
              klass: 'v1/balance',
              id: BALANCE_ID,
              amount: 10_000_000,
              mode: 'momo_test',
              created_at: iso(createdAt),
              updated_at: iso(createdAt),
            }
          : null,
        refunds: [],
        payment_source: {
          klass: 'v1/payment_source',
          id: 100,
          product: 'api',
          channel: 'web',
          referrer: null,
          lib: null,
          lib_version: null,
          api_version: null,
          ip: '203.0.113.7',
          device: null,
          os: null,
          browser: null,
          country: 'Benin',
          city: 'Cotonou',
          region: 'Littoral',
          latitude: 0,
          longitude: 0,
          account_id: ACCOUNT_ID,
          sourceable_type: 'V1::Transaction',
          sourceable_id: transactionId,
          os_version: null,
          browser_version: null,
          device_vendor: null,
        },
      },
      account: {
        klass: 'v1/account',
        id: ACCOUNT_ID,
        name: 'Demo account',
        timezone: 'UTC',
        country: 'BJ',
        reference: 'acc_0000000001',
        public_key: 'pk_sandbox_anonymised',
      },
    });

    return {
      headers: {
        'content-type': 'application/json',
        'X-FEDAPAY-SIGNATURE': signFedaPay(body, secret, signedAt),
      },
      body,
    };
  },
};