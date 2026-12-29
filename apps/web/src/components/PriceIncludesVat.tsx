// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE PRICE INCLUDES VAT, SAID AT THE ORDER BUTTON (workplan 0189, small
 * finding q).
 *
 * Terms section 6 and the pricing page say it: *"Prices include VAT. What you
 * see is what you pay."* The four places that take an order said a price and
 * not that. A consumer is owed the total price, taxes included, right before
 * the order (article 8(2) of the Consumer Rights Directive), so the sentence
 * stands under the one that names the money, above the order button: at the
 * data ceiling, at *Start*, at a pick and at a year ahead.
 *
 * One sentence for everybody. What a business's invoice says about VAT is on
 * the invoice form's own line (`billing.party.vat.treatment.*`), and changes
 * nothing about the amount: what the page shows is what is paid.
 */
import React from 'react';
import { useT } from '../i18n/index.tsx';

export const PriceIncludesVat: React.FC = () => {
  const t = useT();
  return <p data-price-includes-vat>{t('billing.order.vat')}</p>;
};
