// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE NAME FOR A FILE AND A FOLDER (0058 T20): what the writers say of it. In words that say what to do, of
 * the kind whose remedy speaks of a name, and for a person to decide: a second try finds the same.
 */
import { describe, expect, it } from 'vitest';
import { aFileHasTheNameOf, aFolderHasTheNameOf, classifyFailure, isAboutOneFolder, isDecisionError, loggableWords, statedFailureCategoryOf } from './index.ts';

describe('a folder that a file has the name of', () => {
  const refused = aFileHasTheNameOf('Work/Notes');
  it('is told with what to do, and that the folder comes by itself after that', () => {
    expect(refused.message).toBe('The folder Work/Notes cannot be made: a file has that name in the new account. Rename or remove that file there, and the folder comes by itself.');
  });
  it('is about that one folder, so a pass goes on with the others', () => {
    expect(isAboutOneFolder(refused)).toBe(true);
  });
  it('has no name in the operator’s log', () => {
    expect(loggableWords(refused)).not.toMatch(/notes/i);
  });
});

describe('a file that a folder has the name of', () => {
  it('is told with what to do', () => {
    expect(aFolderHasTheNameOf('Work/Notes').message).toBe(
      'Work/Notes cannot be copied: a folder has that name in the new account. Rename or remove that folder there and try again, or leave this file behind.',
    );
  });
});

it.each([
  ['a folder', aFileHasTheNameOf('Notes')],
  ['a file', aFolderHasTheNameOf('Notes')],
])('%s: it is the name that is not taken, and a person decides', (_which, refused) => {
  expect(classifyFailure(refused.message, 'target', statedFailureCategoryOf(refused))).toBe('format_refused');
  expect(isDecisionError(refused)).toBe(true);
});
