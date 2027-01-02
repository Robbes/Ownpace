// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Graph Mail Source Types
 *
 * Types for the Microsoft Graph mail source (workplan 0023, ADR-0006's
 * IMAP-disabled fallback). Graph API v1.0.
 */

/** Configuration for the Graph mail source connection. */
export interface GraphMailSourceConfig {
  /** Microsoft Graph API base URL (default: https://graph.microsoft.com/v1.0) */
  baseUrl?: string;
  /** Azure AD tenant ID */
  tenantId: string;
}

/** Microsoft Graph mailFolder object (the fields we read). */
export interface GraphMailFolder {
  /** Said of a folder that is more than one: `#microsoft.graph.mailSearchFolder` (`isSearchFolder`). */
  readonly '@odata.type'?: string;
  readonly id: string;
  readonly displayName: string;
  readonly parentFolderId?: string;
  readonly childFolderCount?: number;
  readonly totalItemCount?: number;
  /** The size of its messages together, where a listing holds it (`bytesIn`). Microsoft's pages do not name it. */
  readonly sizeInBytes?: number;
  /** Only where it is asked for by its tag: the size of its messages together (`bytesIn`). A number, as text. */
  readonly singleValueExtendedProperties?: ReadonlyArray<{ readonly id?: string; readonly value?: string }>;
}

/** Microsoft Graph message object as returned by the delta $select we issue. */
export interface GraphMessage {
  readonly id: string;
  /** RFC 5322 Message-ID incl. angle brackets — the natural key. May be null. */
  readonly internetMessageId?: string | null;
  readonly receivedDateTime?: string;
  /** When it was sent, by its own date. Not in the answers to a link that a release before alpha.61 stored. */
  readonly sentDateTime?: string;
  readonly lastModifiedDateTime?: string;
  readonly isRead?: boolean;
  readonly isDraft?: boolean;
  readonly flag?: { readonly flagStatus?: 'notFlagged' | 'flagged' | 'complete' };
  /** Only where the listing asked for it (`ListOptions.titles`). Null or absent for a message without one. */
  readonly subject?: string | null;
  /** Present on delta entries for deleted messages; carries no other fields. */
  readonly '@removed'?: { readonly reason: string };
}

/**
 * A message as the reading of header lines selects it (workplan 0188 T2):
 * its id, when it arrived, and its header lines. Graph answers EVERY header
 * line of the message when asked for any (`internetMessageHeaders` cannot be
 * narrowed), so the source cuts them to the names asked for at once.
 */
export interface GraphMessageHeaders {
  readonly id: string;
  readonly receivedDateTime?: string;
  readonly internetMessageHeaders?: ReadonlyArray<{ readonly name?: string; readonly value?: string }>;
}

/** One page of a Graph collection response. */
export interface GraphPage<T> {
  readonly value: ReadonlyArray<T>;
  readonly '@odata.nextLink'?: string;
  readonly '@odata.deltaLink'?: string;
}
