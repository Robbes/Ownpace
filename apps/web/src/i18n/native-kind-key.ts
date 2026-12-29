// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What to call each Google editor type, in the reader's language.
 *
 * ONE MAP, because there are now two screens that name these: the confirm
 * screen's refused-native line ("3 Google Slides will not be copied…") and the
 * wizard's export-policy chooser, which says which kinds a format leaves behind
 * BEFORE the choice is made. A second copy is how "Google Slides" on one screen
 * becomes "Google Presentations" on the other.
 *
 * Keyed by the MIME suffix Drive uses and `migration_discovery.refused_native`
 * stores — `document`, `spreadsheet`, `presentation`, `drawing` — which is the
 * same key `@openmig/shared`'s `GoogleEditorKind` carries, so nothing has to be
 * translated between the table and the sentence.
 *
 * `other` exists for a Google product nobody has met yet: a kind that turns up
 * in a stored count with no row here still produces a sentence rather than a
 * gap. The wizard never reaches it — it iterates `GOOGLE_EDITOR_KINDS`, which
 * are exactly the four — so the fallback belongs to the confirm screen's
 * reading of whatever the ledger holds.
 *
 * And `paper`, the one kind a Dropbox source counts (workplan 0150 T3 (d)):
 * without its row, a Dropbox migration's Paper docs read "Google files" on
 * the confirm screen.
 *
 * ONE OF A KIND HAS ITS OWN NAME (workplan 0189 T18; the owner, 2026-12-29:
 * *"Google-document", "Google-spreadsheet", "Google-presentatie"*). The names
 * above are a product's, and a product's name is a plural: the tick before
 * Start read *1 Google Documenten (1 bestand)*. A sentence that says a count
 * passes it here, and exactly one gets the kind's `.one` name. A sentence
 * that names the kinds without a count passes none, and keeps the plural.
 */

import type { StringKey } from './strings.ts';

const NATIVE_KIND_KEY: Readonly<Record<string, StringKey>> = {
  document: 'discovery.refusedNative.kind.document',
  spreadsheet: 'discovery.refusedNative.kind.spreadsheet',
  presentation: 'discovery.refusedNative.kind.presentation',
  drawing: 'discovery.refusedNative.kind.drawing',
  paper: 'discovery.refusedNative.kind.paper',
};

/** The same kinds, for exactly one file of them. */
const ONE_OF_A_KIND_KEY: Readonly<Record<string, StringKey>> = {
  document: 'discovery.refusedNative.kind.document.one',
  spreadsheet: 'discovery.refusedNative.kind.spreadsheet.one',
  presentation: 'discovery.refusedNative.kind.presentation.one',
  drawing: 'discovery.refusedNative.kind.drawing.one',
  paper: 'discovery.refusedNative.kind.paper.one',
};

/**
 * The string key naming this editor kind, or the catch-all for an unknown
 * one. With a count of exactly one, the key that names one of them.
 */
export function nativeKindKey(kind: string, count?: number): StringKey {
  if (count === 1) return ONE_OF_A_KIND_KEY[kind] ?? 'discovery.refusedNative.kind.other.one';
  return NATIVE_KIND_KEY[kind] ?? 'discovery.refusedNative.kind.other';
}
