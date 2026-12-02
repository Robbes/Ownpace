// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Mollie webhook handler (workplan 0011 T5).
 *
 * Mollie POSTs `id=<paymentId>` when a payment's status changes. The body is
 * untrusted, so we fetch the authoritative payment from Mollie (fetch-on-webhook
 * pattern) and use its round-tripped metadata (tenantId, invoiceId) to drive the
 * invoice/payment state machine under the correct RLS tenant context.
 *
 * Idempotent: Mollie may deliver the same event more than once. Re-applying a
 * terminal transition is a no-op — once an invoice is `paid`/`void` we do not
 * rewrite it, and we always answer 200 so Mollie stops retrying.
 *
 * Asked only about a payment (workplan 0178, the running API's scan): where
 * payments are not set up, every post is 404 `payments_not_set_up`, not a
 * server error; an id that is not of the form Mollie writes is 400
 * `not_a_payment_id`, before Mollie is asked anything; and a payment Mollie
 * does not know is acknowledged, as one without our metadata is.
 * `a-webhook-that-asks-only-about-a-payment.unit.test.ts` holds it.
 *
 * Its refusals answer a machine, Mollie, which reads their statuses and not
 * their words: through the one writer all the same, with a code and a
 * sentence (workplan 0182 T3), and with the statuses as they were.
 */

import { Router } from 'express';
import { idsThatAreNoUuid } from '../../an-id-that-is-no-uuid.ts';
import type { Request, Response } from 'express';
import { and, eq } from 'drizzle-orm';
import * as schema from '@openmig/managed/schema-managed';
import { MollieApiError } from '@mollie/api-client';
import { getMollieService, mollieIsSetUp, type MolliePayment } from '../../services/mollie/index.ts';
import { getDbPool, withTenantDb } from '../../middleware/auth.ts';
import { log } from '@openmig/shared';
import { serverFault } from '../../server-fault.ts';
import { writeRefusal } from '../../write-refusal.ts';

const router = idsThatAreNoUuid(Router());

/**
 * A Mollie payment id, as Mollie writes it: `tr_`, then letters and digits.
 * Mollie's own client checks only the `tr_`, and writes the rest into the path
 * of the request it sends with this service's key, so an id with a `/`, a `?`
 * or a `#` in it would reach past its own part of that path. One that is not
 * of this form is refused before Mollie is asked anything.
 */
export const MOLLIE_PAYMENT_ID = /^tr_[A-Za-z0-9]{1,64}$/;

/**
 * What Mollie took, in cents, from its amount (`"12.00"`, always two
 * decimals), or null for a shape this client cannot read exactly: the books
 * are then told nothing, rather than a guess (0111 slice 5f).
 */
export function centsOfMollieAmount(amount: MolliePayment['amount'] | undefined): number | null {
  if (amount?.currency !== 'EUR' || !/^\d+\.\d{2}$/.test(amount.value)) return null;
  const [euros, cents] = amount.value.split('.');
  const total = Number(euros) * 100 + Number(cents);
  return Number.isSafeInteger(total) && total > 0 ? total : null;
}

/** Map a Mollie payment status to the invoice status it drives. */
function invoiceStatusFor(paymentStatus: MolliePayment['status']): 'paid' | null {
  switch (paymentStatus) {
    case 'paid':
      return 'paid';
    // failed / canceled / expired: a failed PAYMENT is not a failed INVOICE.
    // The document stays `sent` — still owed, still payable, and the pay
    // route can mint a fresh Mollie payment for it. Voiding a document is a
    // bookkeeping act (a deliberate cancellation, 0111 T7's territory), not
    // a payment event; the earlier mapping to `void` also collided with
    // migration 0014's status machine, where void is FINAL — it would have
    // stranded every expired payment's invoice unpayable forever.
    // open / pending / authorized: not terminal — nothing to record yet.
    default:
      return null;
  }
}

/**
 * POST /api/billing/webhooks/mollie
 */
router.post('/mollie', async (req: Request, res: Response) => {
  try {
    // Without a key there is no payment to ask about, so no post is ours:
    // a refusal, not a fault of ours.
    if (!mollieIsSetUp()) {
      writeRefusal(res, 404, { error: 'payments_not_set_up', message: 'Payments are not set up on this service.' });
      return;
    }
    const paymentId = req.body?.id;
    if (!paymentId || typeof paymentId !== 'string') {
      writeRefusal(res, 400, { error: 'payment_id_required', message: 'Mollie posts the payment id as `id`.' });
      return;
    }
    if (!MOLLIE_PAYMENT_ID.test(paymentId)) {
      writeRefusal(res, 400, { error: 'not_a_payment_id', message: 'This is not a Mollie payment id.' });
      return;
    }

    // Fetch the authoritative payment (never trust the webhook body).
    const mollieService = getMollieService();
    let payment: Awaited<ReturnType<typeof mollieService.processWebhook>>;
    try {
      payment = await mollieService.processWebhook(paymentId);
    } catch (error) {
      if (error instanceof MollieApiError && error.statusCode === 404) {
        // Mollie knows no such payment: nothing to record, and an
        // acknowledgement so Mollie stops retrying, as below.
        log.warn(`Mollie webhook ${paymentId}: Mollie knows no such payment`);
        res.status(200).json({ received: true });
        return;
      }
      throw error;
    }

    const tenantId = payment.metadata?.tenantId;
    const invoiceId = payment.metadata?.invoiceId;
    if (typeof tenantId !== 'string' || typeof invoiceId !== 'string') {
      // Nothing we can correlate — ack so Mollie stops retrying, but record it.
      log.warn(`Mollie webhook ${paymentId}: missing tenantId/invoiceId metadata`);
      res.status(200).json({ received: true });
      return;
    }

    const nextStatus = invoiceStatusFor(payment.status);
    if (!nextStatus) {
      // Non-terminal status (open/pending) — acknowledge without a state change.
      res.status(200).json({ received: true });
      return;
    }

    await withTenantDb(tenantId, getDbPool(), async (db) => {
      const rows = await db
        .select({ id: schema.invoice.id, status: schema.invoice.status })
        .from(schema.invoice)
        .where(
          and(
            eq(schema.invoice.id, invoiceId),
            eq(schema.invoice.tenantId, tenantId),
            eq(schema.invoice.paymentId, payment.id),
          ),
        );

      const invoice = rows[0];
      if (!invoice) {
        log.warn(`Mollie webhook ${paymentId}: no matching invoice ${invoiceId}`);
        return;
      }

      // Idempotency: a terminal invoice is never rewritten (double delivery = no-op).
      if (invoice.status === 'paid' || invoice.status === 'void') {
        return;
      }

      // `nextStatus` can only be 'paid' now (see invoiceStatusFor), so this
      // is always the sent → paid landing — a transition migration 0014's
      // machine allows, touching only lifecycle columns. What Mollie took
      // goes with it, for the push to book in Moneybird (0111 slice 5f).
      await db
        .update(schema.invoice)
        .set({
          status: nextStatus,
          paidAt: new Date(payment.paidAt ?? Date.now()),
          paidCents: centsOfMollieAmount(payment.amount),
          updatedAt: new Date(),
        })
        .where(
          and(eq(schema.invoice.id, invoiceId), eq(schema.invoice.tenantId, tenantId)),
        );
    });

    res.status(200).json({ received: true });
  } catch (error) {
    serverFault(res, 'webhook_failed', 'processing this webhook', error);
  }
});

/**
 * GET /api/billing/webhooks/mollie/test — dev-only config check.
 */
router.get('/mollie/test', (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production') {
    writeRefusal(res, 404, { error: 'route_not_found', message: 'There is nothing at this address.' });
    return;
  }
  res.json({
    status: 'Webhook endpoint is configured correctly',
    url: `${process.env.API_URL}/api/billing/webhooks/mollie`,
  });
});

export default router;
