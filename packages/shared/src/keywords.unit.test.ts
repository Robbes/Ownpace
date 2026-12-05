// Copyright 2026 The Ownpace authors (Apache-2.0)
import { describe, it, expect } from 'vitest';
import {
  imapFlagToKeyword,
  keywordToImapFlag,
  imapFlagsToKeywords,
  keywordVersion,
  keywordsOfVersion,
  keywordDifference,
  wholeKeywordSet,
  isNoKeywordChange,
  CARRIED_KEYWORDS,
} from './keywords.ts';
import { keywordCursorKey, windowCursorKey } from './recent-window.ts';

describe('keyword mapping', () => {
  it('maps IMAP system flags to JMAP keywords', () => {
    expect(imapFlagToKeyword('\\Seen')).toBe('$seen');
    expect(imapFlagToKeyword('\\Flagged')).toBe('$flagged');
    expect(imapFlagToKeyword('\\Draft')).toBe('$draft');
    expect(imapFlagToKeyword('\\Answered')).toBe('$answered');
    expect(imapFlagToKeyword('\\Deleted')).toBeUndefined();
  });

  it('round-trips keyword -> flag', () => {
    expect(keywordToImapFlag('$seen')).toBe('\\Seen');
    expect(keywordToImapFlag('$answered')).toBe('\\Answered');
  });

  it('maps a flag set, dropping unmodeled flags and de-duplicating', () => {
    expect(imapFlagsToKeywords(['\\Seen', '\\Recent', '\\Seen', '\\Flagged'])).toEqual(['$seen', '$flagged']);
  });
});

describe('kept in step (workplan 0171 §5.3)', () => {
  it('passes $Forwarded, $Junk and $NotJunk through, and nothing else', () => {
    expect(imapFlagsToKeywords(['$Forwarded', '$Junk', '$NotJunk', '$Label1', 'NonJunk'])).toEqual([
      '$forwarded',
      '$junk',
      '$notjunk',
    ]);
    expect(keywordToImapFlag('$notjunk')).toBe('$NotJunk');
  });

  it('records keywords as kw: and the sorted keywords, the same whatever order they were listed in', () => {
    expect(keywordVersion(['$seen', '$flagged'])).toBe('kw:$flagged $seen');
    expect(keywordVersion(['$flagged', '$seen', '$seen'])).toBe('kw:$flagged $seen');
    // None is a message nobody has read, recorded as such.
    expect(keywordVersion([])).toBe('kw:');
    // Only the keywords carried across count.
    expect(keywordVersion(['$seen', '$label1'])).toBe('kw:$seen');
  });

  it('reads a record back, and nothing that is not one', () => {
    expect(keywordsOfVersion('kw:$flagged $seen')).toEqual(['$flagged', '$seen']);
    expect(keywordsOfVersion('kw:')).toEqual([]);
    expect(keywordsOfVersion(undefined)).toBeUndefined();
    expect(keywordsOfVersion('"etag-1"')).toBeUndefined();
  });

  it('is the difference: what the source set and took off, and no other keyword', () => {
    const change = keywordDifference(['$seen', '$answered'], ['$seen', '$flagged']);
    expect(change).toEqual({ add: ['$flagged'], remove: ['$answered'] });
    expect(isNoKeywordChange(keywordDifference(['$seen'], ['$seen']))).toBe(true);
  });

  it('gives a row with no record the whole set: every keyword carried across, set or taken off', () => {
    const change = wholeKeywordSet(['$seen']);
    expect(change.add).toEqual(['$seen']);
    expect([...change.add, ...change.remove].sort()).toEqual([...CARRIED_KEYWORDS].sort());
  });

  it('keeps the keyword cursor under a key no collection path can make, apart from the window’s', () => {
    expect(keywordCursorKey('INBOX')).toBe('\u0001keywords\u0001INBOX');
    expect(keywordCursorKey('INBOX')).not.toBe(windowCursorKey('INBOX'));
  });
});
