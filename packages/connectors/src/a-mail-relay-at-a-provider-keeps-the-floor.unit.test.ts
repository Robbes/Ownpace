// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A mail relay at a named provider keeps the TLS floor (workplan 0185 T2).
 *
 * The notifications go out through whatever relay the operator sets, and
 * that can be Gmail's or Microsoft 365's (`smtp.gmail.com`,
 * `smtp.office365.com`). nodemailer opens its own socket, so the floor
 * reaches it as TLS options, as it reaches imapflow; any other relay keeps
 * Node's default floor. Read from what nodemailer is handed.
 */
import { describe, expect, it, vi } from 'vitest';

const handed: Array<Record<string, unknown>> = [];
vi.mock('nodemailer', () => ({
  createTransport: (options: Record<string, unknown>) => {
    handed.push(options);
    return { sendMail: () => Promise.resolve({}) };
  },
}));

const { smtpTransport } = await import('./smtp-transport.ts');

async function optionsFor(host: string, extra: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  handed.length = 0;
  await smtpTransport({ host, port: 465, secure: true, from: 'a@example.org', ...extra } as Parameters<typeof smtpTransport>[0])({
    from: 'a@example.org',
    to: ['b@example.org'],
    subject: 's',
    body: 'b',
  });
  return handed[0] ?? {};
}

describe('a mail relay at a named provider keeps the TLS floor (workplan 0185 T2)', () => {
  it.each(['smtp.gmail.com', 'smtp.office365.com'])('holds %s to TLS 1.3', async (host) => {
    expect((await optionsFor(host))['tls']).toEqual({ minVersion: 'TLSv1.3' });
  });

  it('leaves any other relay at the default floor', async () => {
    expect((await optionsFor('smtp.example.org'))['tls']).toBeUndefined();
  });

  it('keeps the dev relay opt-out beside the floor', async () => {
    expect((await optionsFor('smtp.example.org', { allowSelfSignedCertificate: true }))['tls']).toEqual({
      rejectUnauthorized: false,
    });
  });
});
