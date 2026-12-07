// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A mail relay at a named provider keeps the TLS floor (workplan 0185 T2).
 *
 * The notifications go out through whatever relay the operator sets, and
 * that can be Gmail's (`smtp.gmail.com`), held to TLS 1.3. nodemailer opens
 * its own socket, so the floor reaches it as TLS options, as it reaches
 * imapflow. Any other relay keeps Node's default floor, Exchange Online's
 * (`smtp.office365.com`) among them: nothing has read it negotiate TLS 1.3
 * (`tls-floor-hosts.ts`). Read from what nodemailer is handed: the floor is
 * chosen by the relay's name alone.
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
  it('holds smtp.gmail.com to TLS 1.3', async () => {
    expect((await optionsFor('smtp.gmail.com'))['tls']).toEqual({ minVersion: 'TLSv1.3' });
  });

  it.each(['smtp.office365.com', 'smtp.example.org'])('leaves %s at the default floor', async (host) => {
    expect((await optionsFor(host))['tls']).toBeUndefined();
  });

  it('keeps the dev relay opt-out beside the floor', async () => {
    expect((await optionsFor('smtp.example.org', { allowSelfSignedCertificate: true }))['tls']).toEqual({
      rejectUnauthorized: false,
    });
  });
});
