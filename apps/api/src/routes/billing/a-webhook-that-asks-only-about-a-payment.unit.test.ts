// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A WEBHOOK THAT ASKS MOLLIE ONLY ABOUT A PAYMENT (workplan 0178, the running
 * API's scan, read once on a throwaway stack on 2026-11-29).
 *
 * `POST /api/billing/webhooks/mollie` takes no sign-in: Mollie posts
 * `id=<payment id>`, and the handler asks Mollie for that payment with this
 * service's key, so the body is never trusted. Two of its answers were wrong:
 *
 *  - On a service where payments are not set up (no `MOLLIE_API_KEY`), every
 *    post was a server error, "a fault on our side", with a reference and a
 *    stack in the log. Nothing is wrong there: no payment can exist. Now it is
 *    404, `payments_not_set_up`, and Mollie is not asked.
 *  - With a key, the id went to Mollie's client as it came. That client checks
 *    only that an id starts with `tr_`, and writes it into the path of the
 *    request it sends with the key, so an id with a `/`, a `?` or a `#` in it
 *    reached past its own part of that path. Now an id that is not of the form
 *    Mollie writes (`tr_`, then letters and digits) is refused, 400
 *    `not_a_payment_id`, before Mollie is asked anything.
 *
 * And a payment Mollie does not know (its 404) is acknowledged, 200, as one
 * without our metadata already was: nothing to record, and Mollie stops
 * retrying. A payment it does know is read as before.
 *
 * The order of the cases matters: the first runs with no key, before the
 * service's singleton exists; the rest run with a key that no request ever
 * uses, because `processWebhook` is replaced for each of them.
 */

import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from 'vitest';
import express from 'express';
import request from 'supertest';
import { MollieApiError } from '@mollie/api-client';
import { log } from '@openmig/shared';
import { MollieService } from '../../services/mollie/index.ts';
import router, { MOLLIE_PAYMENT_ID } from './webhooks.ts';

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use('/api/billing/webhooks', router);

const post = (id: string | undefined) => {
  const r = request(app).post('/api/billing/webhooks/mollie').type('form');
  return id === undefined ? r.send('') : r.send({ id });
};

const keyBefore = process.env.MOLLIE_API_KEY;
afterAll(() => {
  if (keyBefore === undefined) delete process.env.MOLLIE_API_KEY;
  else process.env.MOLLIE_API_KEY = keyBefore;
});

beforeEach(() => {
  for (const level of ['error', 'warn', 'info', 'debug'] as const) vi.spyOn(log, level).mockImplementation(() => {});
});

describe('the Mollie webhook on a service where payments are not set up', () => {
  beforeAll(() => {
    delete process.env.MOLLIE_API_KEY;
  });

  it('answers 404 payments_not_set_up, not a server error, for any post', async () => {
    for (const id of ['tr_WDqYK6vllg', 'seed:demo-owner-a', undefined]) {
      const res = await post(id);
      expect(res.status, String(id)).toBe(404);
      expect(res.body.error, String(id)).toBe('payments_not_set_up');
      expect(typeof res.body.message, String(id)).toBe('string');
      expect(log.error).not.toHaveBeenCalled();
    }
  });
});

describe('the Mollie webhook on a service with a Mollie key', () => {
  let asked: ReturnType<typeof vi.spyOn>;

  beforeAll(() => {
    process.env.MOLLIE_API_KEY = 'test_aKeyNoRequestEverUses';
  });

  beforeEach(() => {
    asked = vi.spyOn(MollieService.prototype, 'processWebhook').mockResolvedValue({
      id: 'tr_WDqYK6vllg',
      status: 'open',
      amount: { value: '12.10', currency: 'EUR' },
      metadata: null,
    });
  });

  it.each([
    ['a path of its own', 'tr_x/../../customers'],
    ['a query', 'tr_x?testmode=true'],
    ['a fragment', 'tr_x#y'],
    ['a dot segment', 'tr_..'],
    ['an encoded slash', 'tr_x%2F..%2Fcustomers'],
    ['a space', 'tr_x y'],
    ['another resource', 'cst_8wmqcHMN4U'],
    ['no Mollie id at all', 'seed:demo-owner-a'],
    ['the prefix alone', 'tr_'],
  ])('refuses %s, 400 not_a_payment_id, and never asks Mollie', async (_what, id) => {
    const res = await post(id);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('not_a_payment_id');
    expect(typeof res.body.message).toBe('string');
    expect(asked).not.toHaveBeenCalled();
  });

  it('refuses a post with no id, 400, in the refusal shape the description gives', async () => {
    const res = await post(undefined);
    expect(res.status).toBe(400);
    expect(typeof res.body.error).toBe('string');
    expect(typeof res.body.message).toBe('string');
    expect(asked).not.toHaveBeenCalled();
  });

  it('asks Mollie about a payment id as Mollie writes it, and acknowledges one without our metadata', async () => {
    const res = await post('tr_WDqYK6vllg');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
    expect(asked).toHaveBeenCalledWith('tr_WDqYK6vllg');
  });

  it('acknowledges a payment Mollie does not know, 200, and records it, without a server error', async () => {
    asked.mockRejectedValueOnce(new MollieApiError('No payment exists with token tr_UnknownToUs1.', { statusCode: 404 }));
    const res = await post('tr_UnknownToUs1');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
    expect(log.error).not.toHaveBeenCalled();
    expect(log.warn).toHaveBeenCalled();
  });

  it('still answers a fault of ours, or of Mollie, as one: 500, with a reference', async () => {
    asked.mockRejectedValueOnce(new MollieApiError('Something went wrong at Mollie.', { statusCode: 503 }));
    const res = await post('tr_WDqYK6vllg');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('webhook_failed');
  });
});

describe('MOLLIE_PAYMENT_ID, the form a payment id must have', () => {
  it('takes what Mollie writes and nothing that could leave its part of a path', () => {
    for (const ok of ['tr_WDqYK6vllg', 'tr_7UhSN1zuXS', 'tr_a']) expect(MOLLIE_PAYMENT_ID.test(ok), ok).toBe(true);
    for (const no of ['tr_', 'tr_x/y', 'tr_x?y', 'tr_x#y', 'tr_x.y', 'tr_x%2F', 'TR_abc', ' tr_abc', 'tr_abc\n', `tr_${'a'.repeat(65)}`]) {
      expect(MOLLIE_PAYMENT_ID.test(no), JSON.stringify(no)).toBe(false);
    }
  });
});
