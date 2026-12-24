// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE SCRIPT OF A CALLBACK PAGE: it hands a result to the page behind the
 * window, and only to one at this app's own address (workplan 0163 §4.3).
 *
 * The page a Google, Microsoft or Dropbox consent ends on wrote it twice, and
 * Cirrux's once more, with a second copy of the encoding that keeps a value
 * inside its string. A token, an account's name and a provider's own words
 * travel in it, so that encoding stands here, once, and is not exported: a
 * page that hands something back does it through this.
 *
 * `callbackPageHeaders` permits it by its hash.
 */

/** A JS string literal that cannot break out of its <script> block. */
function jsString(value: unknown): string {
  return JSON.stringify(JSON.stringify(value)).replace(/</g, '\\u003c');
}

/**
 * The whole block. The window stays open to be read, unless `noOpener` is
 * given: then it closes once it has handed its result over, and says that
 * sentence in its first paragraph where no page is behind it to take it. A
 * page that says "handing the result back" while nothing arrives is the
 * owner's "it told me it worked" of 2026-09-02.
 */
export function handBackScript(payload: object, webOrigin: string, noOpener?: string): string {
  return (
    '<script>' +
    `const payload = JSON.parse(${jsString(payload)});` +
    `const target = JSON.parse(${jsString(webOrigin)});` +
    (noOpener === undefined
      ? 'if (window.opener) { window.opener.postMessage(payload, target); }'
      : 'if (window.opener) { window.opener.postMessage(payload, target); window.close(); }' +
        ` else { document.querySelector('p').textContent = JSON.parse(${jsString(noOpener)}); }`) +
    '</script>'
  );
}
