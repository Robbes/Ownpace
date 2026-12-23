// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * INVOICE DETAILS COME FIRST (workplan 0111, decision 14: "a yes or a pick
 * that leaves Free asks for them first").
 *
 * The API refuses a yes or a pick of a paid tier with 409
 * `invoice_details_first` while the organisation has given no invoice
 * details: an invoice is made out to somebody. Where a yes or a pick can be
 * refused for that (the data ceiling, *Pick a tier*, and the question at
 * *Start*), this line says why in the page's language, and links to the card
 * that asks for them, `/billing#invoice-details`. The card brings itself into
 * view (`useBroughtIntoView`, `BroughtIntoView.tsx`), from another page and
 * from the Billing page alike.
 */
import React from 'react';
import axios from 'axios';
import { Link } from 'react-router';
import { useT } from '../i18n/index.tsx';

/** Where the Invoice details card is: its anchor on the Billing page. */
export const INVOICE_DETAILS_ANCHOR = 'invoice-details';

/** Whether a refused yes or pick was refused for want of invoice details. */
export function isInvoiceDetailsFirst(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  const data: unknown = error.response?.data;
  return !!data && typeof data === 'object' && (data as { error?: unknown }).error === 'invoice_details_first';
}

const InvoiceDetailsFirst: React.FC = () => {
  const t = useT();
  return (
    <p className="text-red-800" role="alert">
      {t('billing.detailsFirst')}{' '}
      <Link to={`/billing#${INVOICE_DETAILS_ANCHOR}`} className="font-medium underline">
        {t('billing.detailsFirst.link')}
      </Link>
    </p>
  );
};

export default InvoiceDetailsFirst;
