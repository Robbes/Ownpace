// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LIST OF WHO WRITES THAT COULD NOT BE READ, OR WAS REFUSED (ADR-0056;
 * workplan 0188 §6).
 *
 * Said in the list's place by the two pages that read one (`WhoWrites`,
 * `WhoWritesOverview`), never as an empty list (hard rule 9), with the
 * server's sentence in the reader's language.
 *
 * In the shape the queues give the two (`queues/primitives.tsx`,
 * `QueueScreen`): a failure is red, and a refusal is amber. The list being
 * for somebody else, or switched off here, is the product working: the
 * reader needs the sentence, and no alarm. A refusal is an answer of the
 * server's with a status of 400 to 499; a fault of ours, and no answer at
 * all, is a failure.
 */
import React from 'react';
import axios from 'axios';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { useT } from '../i18n/index.tsx';
import { serverMessage } from '../services/api.ts';

/** Did the server answer, and refuse? */
export function isRefusal(error: unknown): boolean {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  return status !== undefined && status >= 400 && status < 500;
}

export const WhoWritesNotRead: React.FC<{ error: unknown; className?: string }> = ({ error, className = 'mt-4' }) => {
  const t = useT();
  const refused = isRefusal(error);
  const Icon = refused ? AlertTriangle : AlertCircle;
  return (
    <div
      role="alert"
      className={`${className} flex items-start gap-2 rounded-lg p-4 text-sm ${refused ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-800'}`}
    >
      <Icon className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
      <div>
        {/* A space between the two, so that what is read out, and what is copied, is two sentences. */}
        <p className="font-medium">{t('whoWrites.loadFailed')}</p>{' '}
        <p className="mt-1">{serverMessage(error)}</p>
      </div>
    </div>
  );
};
