// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The question at *Start* (workplan 0109 T6, the path axis; ADR-0014: *"a
 * path waits for the yes at activation"*).
 *
 * When starting these migrations would run more at the same time than the
 * organisation's tier runs, the server refuses the start (`PathsNeedAYes`), so
 * the step asks first, with both ways on side by side (the owner, 2026-10-04):
 * move up, at the monthly said, and start everything; or start what fits now,
 * and leave the rest set up. The plain *Start* gives way to the two while the
 * question stands (`onAsking`), since pressing it would only be refused.
 *
 * Every step up is consented and paid for, so a press of *Move up* is not yet
 * the yes: it asks once more with the money said, as the Billing page does,
 * and only "Yes, I agree" sends the tier and the price shown. A refusal is
 * said beside the question, which is asked again from the server.
 *
 * The server's own rule answers the question (`GET /billing/paths`), so the
 * question asked is the refusal the start would get. During the alpha it is
 * a note: nothing waits for a yes and everything starts. Managed only, and for
 * owners and admins, who can say yes; anyone else, and a read that fails, sees
 * the step as it was, and the server's refusal says the rest. Rendered
 * through `PathsAtStartNote`, which keeps it out of the appliance's bundle.
 */
import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { billingApi } from '../services/billing-service.ts';
import { serverMessage } from '../services/api.ts';
import InvoiceDetailsFirst, { isInvoiceDetailsFirst } from './InvoiceDetailsFirst.tsx';
import { BeginNow, useYesAsksToBegin } from './BeginNow.tsx';
import { PriceIncludesVat } from './PriceIncludesVat.tsx';
import { isSelfHost } from '../services/edition.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import { useT, useFormatters } from '../i18n/index.tsx';
import { tierName } from '../i18n/tier-name.ts';
import { planSize } from '../i18n/plan-size.ts';

export interface PathsAtStartProps {
  /** The migrations *Start* would start, in the order it starts them. */
  readonly mappingIds: ReadonlyArray<string>;
  /** Whether *Start* may not be pressed now (a start under way, a tick-box not yet ticked): the buttons wait too. */
  readonly disabled: boolean;
  /** Told whether the question stands, so the plain *Start* can give way to it. */
  readonly onAsking: (asking: boolean) => void;
  /** Start them: every one, or only those named. */
  readonly onStart: (only?: ReadonlyArray<string>) => void;
}

/**
 * THE TWO WAYS ARE DRAWN ALIKE (workplan 0189, small finding p; the owner,
 * 2026-12-28: *"Yearly, nothing pre-chosen"*). The paid way was the only
 * filled button of the two, which chooses for the person on a question that
 * is theirs. One shape for both. The order button in the question that
 * follows keeps its own, filled: an order has to be unmistakable.
 */
const WAY =
  'min-h-[44px] px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 font-medium';

export const PathsAtStart: React.FC<PathsAtStartProps> = ({ mappingIds, disabled, onAsking, onStart }) => {
  const t = useT();
  // The plan's name in the page's language (the owner, 2026-11-24: Dutch names in Dutch copy).
  const named = (plan: { readonly id: string; readonly name: string }) => tierName(t, plan);
  const { currency, number } = useFormatters();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const canManage = user?.role === 'owner' || user?.role === 'admin';
  const [confirming, setConfirming] = React.useState(false);

  const forecast = useQuery({
    queryKey: ['billing-paths', mappingIds.join(',')],
    queryFn: () => billingApi.getPathsAtStart(mappingIds),
    enabled: canManage && !isSelfHost() && mappingIds.length > 0,
    retry: false,
  });
  const f = forecast.data;
  const asking = f !== undefined && f.past && f.holds;

  React.useEffect(() => {
    onAsking(asking);
  }, [asking, onAsking]);
  React.useEffect(() => () => onAsking(false), [onAsking]);

  // Read only while an order is asked for here.
  const asksToBegin = useYesAsksToBegin(asking);

  const yes = useMutation({
    mutationFn: (body: { tierId: string; priceEur: number; beginNow?: true }) => billingApi.sayYesToPaths(body),
    onSuccess: async () => {
      setConfirming(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['billing-ceiling'] }),
        queryClient.invalidateQueries({ queryKey: ['billing-paths'] }),
        // The first yes after Free opens the withdrawal window.
        queryClient.invalidateQueries({ queryKey: ['billing-withdrawal'] }),
      ]);
      onStart();
    },
    onError: () => {
      // Asked again: the tier, the price or the slots may have moved.
      setConfirming(false);
      void queryClient.invalidateQueries({ queryKey: ['billing-paths'] });
    },
  });

  // The table is in whole euros; `currency` takes cents.
  const eur = (whole: number): string => currency(whole * 100, 'EUR');
  // In the one unit, as the note at the data ceiling (`CeilingAtStart`).
  const size = (gb: number): string => planSize(gb, number);
  if (!f) return null;
  if (!f.past) {
    // ANNOUNCED BEFORE IT HAPPENS (ADR-0014; workplan 0189 T21): no migration
    // ran this month, so it bills nothing, and this start brings a plan back:
    // the data's, or the one the person picked, which rests in such a month
    // (the owner, 2026-12-29). It informs and asks nothing: the plan was
    // agreed before.
    const back = f.holds ? (f.aPathBringsBack ?? null) : null;
    if (!back) return null;
    return (
      <p role="note" data-paths-bring-back className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-800">
        {t(back.by === 'picked' ? 'paths.atStart.bringsBackPicked' : 'paths.atStart.bringsBack', {
          tier: named(back),
          monthly: eur(back.monthlyEur),
          moved: size(back.gbCounted),
        })}
      </p>
    );
  }
  const sentence = t('paths.atStart', { after: f.after, tier: named(f.tier), paths: f.tier.paths });

  if (!f.holds) {
    return (
      <div role="note" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-1">
        <p>{sentence}</p>
        <p>{t('paths.atStart.alpha')}</p>
      </div>
    );
  }

  const needs = f.needs;
  const total = mappingIds.length;
  const busy = disabled || yes.isPending;
  return (
    <section data-paths-at-start className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-3">
      <p>{sentence}</p>
      {yes.isError &&
        (isInvoiceDetailsFirst(yes.error) ? (
          <InvoiceDetailsFirst />
        ) : (
          <p className="text-red-800" role="alert">
            <span className="font-medium">{t('billing.ceiling.yesFailed')}</span> {serverMessage(yes.error)}
          </p>
        ))}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-amber-200 bg-white p-3 space-y-2 text-gray-900">
          {needs ? (
            <>
              <h3 className="font-medium">{t('paths.atStart.moveUp', { tier: named(needs) })}</h3>
              <p>{t('paths.atStart.moveUp.what', { paths: needs.paths, monthly: eur(needs.monthlyEur) })}</p>
              {confirming ? (
                <div role="alertdialog" aria-live="polite" className="space-y-2">
                  <p>{t('billing.ceiling.confirm.moveUp', { monthly: eur(needs.monthlyEur), tier: named(needs) })}</p>
                  <PriceIncludesVat />
                  {asksToBegin && <BeginNow />}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        // `beginNow` only when the order button says so (slice 7e).
                        yes.mutate({ tierId: needs.id, priceEur: needs.monthlyEur, ...(asksToBegin ? { beginNow: true } : {}) })
                      }
                      disabled={busy}
                      className="inline-flex items-center gap-1 min-h-[44px] px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium"
                    >
                      {yes.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                      {t('billing.order.button')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(false)}
                      disabled={busy}
                      className="min-h-[44px] px-3 py-1.5 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                    >
                      {t('billing.ceiling.confirm.no')}
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirming(true)} disabled={busy} className={WAY}>
                  {t('paths.atStart.moveUp.button', { tier: named(needs) })}
                </button>
              )}
            </>
          ) : (
            <p>{t('paths.atStart.talkToUs')}</p>
          )}
        </div>
        <div className="rounded-lg border border-amber-200 bg-white p-3 space-y-2 text-gray-900">
          <h3 className="font-medium">{t('paths.atStart.fits')}</h3>
          {f.fits.length > 0 ? (
            <>
              <p>{t('paths.atStart.fits.what', { count: f.fits.length, total, tier: named(f.tier) })}</p>
              <button type="button" onClick={() => onStart(f.fits)} disabled={busy} className={WAY}>
                {t('paths.atStart.fits.button', { count: f.fits.length, total })}
              </button>
            </>
          ) : (
            <p>{t('paths.atStart.fits.none')}</p>
          )}
        </div>
      </div>
    </section>
  );
};

export default PathsAtStart;
