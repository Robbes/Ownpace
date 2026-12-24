// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN IMAGE THAT COULD NOT BE HAD THIS MINUTE (workplan 0163 T14, 2026-12-24).
 *
 * Twice that morning Docker Hub answered a GitHub runner's first request with a
 * page for a browser ("Just a moment..."), and the integration tests ended
 * before one of them had run. On 25 November its sign-in service did not answer
 * in time, with the same end. Testcontainers asks once for each image.
 *
 * So each image is asked for up to five times, with the waits the workflows
 * give the download of stalwart-cli: 5, 15, 45 and 135 seconds. In between it
 * says which image, which attempt and what Docker answered, without the page.
 * An image that does not exist (404: a wrong tag or digest) is refused at once,
 * since no wait makes one.
 *
 * A fetch that breaks off halfway is asked for again too. Testcontainers hears
 * that a fetch has ended and not how, and the container that needs the image
 * would then fail with "No such image". So the image is looked for afterwards.
 *
 * It sits on the one client Testcontainers starts every container of a run
 * through, its own helper among them, so no image has to be listed here. It
 * imports nothing of it but a type, so its rules are unit-tested on their own
 * (`patient-pulls.unit.test.ts`), and once with the library itself, against a
 * stand-in for Docker.
 */

import { setTimeout as sleep } from 'node:timers/promises';
import type { ContainerRuntimeClient } from 'testcontainers';

/** The part of Testcontainers' client that fetches images. */
type Images = Pick<ContainerRuntimeClient['image'], 'pull' | 'exists'>;

/** The seconds between five attempts. */
export const WAITS_S: readonly number[] = [5, 15, 45, 135];

/**
 * Testcontainers' helper, which removes a run's containers and networks when
 * the run ends. The library names it by a tag alone, and it is handed Docker's
 * socket; every other image the tests start has its digest, so this one has too.
 * Its tag is the one the installed library asks for (the unit test holds that),
 * and its digest the one Docker Hub's tag API and Google's copy of Docker Hub
 * both gave on 2026-12-24.
 */
export const HELPER_IMAGE =
  'testcontainers/ryuk:0.14.0@sha256:7c1a8a9a47c780ed0f983770a662f80deb115d95cce3e2daa3d12115b8cd28f0';

/** What Docker answered, on one line, without a page that was meant for a browser. */
export function answerOf(refusal: unknown): string {
  const said = refusal instanceof Error ? refusal.message : String(refusal);
  const page = said.search(/<!doctype html|<html/i);
  const words = (page < 0 ? said : `${said.slice(0, page)}a web page`).replace(/\s+/g, ' ').trim();
  return words.length > 300 ? `${words.slice(0, 300)}…` : words;
}

/** Docker's answer for an image that does not exist. */
function doesNotExist(refusal: unknown): boolean {
  return (refusal as { statusCode?: unknown } | null | undefined)?.statusCode === 404;
}

/** From here on, `images` asks for an image again when a registry could not give it. */
export function fetchPatiently(images: Images): void {
  const once = images.pull.bind(images);
  const attempts = WAITS_S.length + 1;

  images.pull = async (imageName, opts) => {
    const name = imageName.string;
    for (let attempt = 1; ; attempt += 1) {
      let refusal: unknown;
      try {
        await once(imageName, opts);
        if (await images.exists(imageName)) {
          if (attempt > 1) console.log(`[Testcontainers] ${name}: fetched, on attempt ${attempt}.`);
          return;
        }
        refusal = new Error('the fetch ended, and the image is not there');
      } catch (err) {
        if (doesNotExist(err)) throw err;
        refusal = err;
      }
      const seconds = WAITS_S[attempt - 1];
      if (seconds === undefined) {
        throw new Error(
          `${name} could not be fetched in ${attempts} attempts. This is not a test failure: no test ran. ` +
            `Docker's last answer: ${answerOf(refusal)}`,
        );
      }
      console.warn(
        `[Testcontainers] ${name}: attempt ${attempt} of ${attempts} failed, the next in ${seconds} s. ` +
          `Docker's answer: ${answerOf(refusal)}`,
      );
      await sleep(seconds * 1000);
    }
  };
}
