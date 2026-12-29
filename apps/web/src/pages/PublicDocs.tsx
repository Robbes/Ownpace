// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE GUIDES, FOR A VISITOR WITHOUT AN ACCOUNT (workplan 0152; the owner,
 * 2026-10-04: *"Guide links on the Leaving pages: yes, make public"*).
 *
 * The site's *Leaving …* pages link a guide section for each limit they name,
 * such as `/docs/google#gmail` (0152 T5 (a)). The guides were signed-in pages,
 * so a visitor without an account was sent to the sign-in page instead, and
 * the link had to say *sign in first*. Now `/docs` and `/docs/<guide>` answer
 * everybody on managed: inside `Layout` for a session, as before, and here
 * for anybody else (`GuidesForEverybody` in `AppRoutes.tsx` chooses, on
 * `useSignedIn`). The guide is the same page, `Docs`, through the route's
 * `<Outlet />`, and it asks the API nothing without a session (`Docs.tsx`
 * says why).
 *
 * THE FRONT DOOR'S LOOK (0152 T9), as `/login` and `/request-access` draw it:
 * the way back to the site, the site's mark, and its teal for the links this
 * page adds. The guide inside keeps the app's colours, as every page beyond
 * those two does until 0153 reviews the palette (T9 (b)).
 *
 * WHAT THE SIDEBAR WOULD HAVE CARRIED, since this is outside `Layout`:
 *
 * - the language switch, because a guide is read in a language, and a
 *   visitor from the Dutch site may have a browser set to English
 *   (`LanguageSwitch`, the pages outside `Layout` since 0145 T6). The site's
 *   links carry the page's language as `?locale=`, so that visitor does not
 *   need it: taken once, on arrival, as `RequestAccess` takes it;
 * - the way in, for a visitor who has an account after all, in the request
 *   page's words;
 * - a person to write to (0144 T6 (a)) and the build stamp
 *   (`scripts/a-version-you-can-see-before-you-sign-in.unit.test.ts`);
 * - a new page starts at the top, as it does in `Layout` (0145 T3 (a));
 * - the tab's title, *Setup guides — Ownpace* (0145 T3 (b)): the bundle's
 *   own title named no screen and no language. A guide's own name stands
 *   before it, *Google — Setup guides — Ownpace* (0189 T17).
 *
 * THE FRAME AROUND THE GUIDE (the UX sweep, 2026-10-17): the guide's card
 * starts below the mark instead of on it, and the block under it, the way in,
 * a person to write to and the build stamp, is a `<footer>`: it sat outside
 * every landmark.
 *
 * THE ALPHA, AS A VISITOR READS IT (0152 T1 (a); the owner, 2026-10-05: *"Do
 * suggestions for non alpha viewers"*). Not the note: its welcome is written
 * for the people invited, and a visitor here has no session. So under the
 * title, while the deployment runs the alpha, the fact the public site says
 * under its header: *"Ownpace is in its Alpha, by invitation. Nothing is
 * charged during the Alpha."*, and *Request access* (`AlphaVisitorLine`). A
 * member who opens a guide signed in reads it inside `Layout`, under the
 * welcome, as before.
 *
 * The appliance never comes here: it has nobody to sign in, so `useSignedIn`
 * is always true there and its guides stay in its layout.
 */
import React from 'react';
import { Link, Outlet, useSearchParams } from 'react-router';
import { useLocale, useT } from '../i18n/index.tsx';
import { LOCALES, type Locale } from '../i18n/strings.ts';
import BackToSite from '../components/BackToSite.tsx';
import SiteMark from '../components/SiteMark.tsx';
import LanguageSwitch from '../components/LanguageSwitch.tsx';
import SupportLine from '../components/SupportLine.tsx';
import BuildStamp from '../components/BuildStamp.tsx';
import { AlphaVisitorLine } from '../components/AlphaNote.tsx';
import { useNewPageAtTheTop, useNewPageTakesFocus } from '../components/NewPageAtTheTop.tsx';
import { TabNamedByThePage, tabTitle } from '../components/tab-title.tsx';

const PublicDocs: React.FC = () => {
  const t = useT();
  const { locale, setLocale } = useLocale();
  const [search] = useSearchParams();
  useNewPageAtTheTop();
  // A link from one guide to another gives the new guide's heading focus, or
  // its section's (0145 T3 (b)), as inside the app.
  const frame = React.useRef<HTMLDivElement>(null);
  useNewPageTakesFocus(frame);
  // A guide names the tab, as it does inside the app's frame (workplan 0189
  // T17, F37): which guide, then this page. The list keeps this page's name.
  const [namedByThePage, setNamedByThePage] = React.useState<string | null>(null);
  React.useEffect(() => {
    // Put the tab's old title back on the way out, so a page that sets none
    // of its own does not go on calling itself the guides.
    const before = document.title;
    document.title = tabTitle(namedByThePage ?? t('nav.docs'));
    return () => {
      document.title = before;
    };
  }, [t, namedByThePage]);
  /**
   * `?locale=` rides on the guide links of the site's Leaving pages
   * (`site/build.mjs`), so a reader of the Dutch page reads the Dutch guide.
   * Matched against the list, as `RequestAccess` matches it: an unknown value
   * is ignored. Once, on arrival, and before the first paint, so the guide is
   * not drawn in the other language first; the article scrolls to its section
   * again when its text changes (`GuideArticle`).
   */
  React.useLayoutEffect(() => {
    const asked = search.get('locale');
    const known = LOCALES.find((l): l is Locale => l === asked);
    if (known && known !== locale) setLocale(known);
  }, []);

  return (
    <div ref={frame} className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        {/* The guide below is padded `p-6`; the frame lines up with its text. */}
        <header className="px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <BackToSite />
            <LanguageSwitch />
          </div>
          <div className="mt-6 flex items-center gap-3">
            <SiteMark className="w-10 h-10 shrink-0" />
            {/* The screen's name, as `Layout`'s header gives it to somebody
                whose menu names the guides; a guide's own `#` is an `<h2>`. */}
            <h1 className="text-2xl font-extrabold text-gray-900">{t('nav.docs')}</h1>
          </div>
          <AlphaVisitorLine className="mt-4" />
        </header>

        <main className="mt-6">
          <TabNamedByThePage value={setNamedByThePage}>
            <Outlet />
          </TabNamedByThePage>
        </main>

        <footer className="px-6 mt-8 text-center space-y-2">
          <p>
            <Link to="/login" className="text-sm text-site-teal hover:underline">
              {t('access.backToSignIn')}
            </Link>
          </p>
          <SupportLine />
          <BuildStamp />
        </footer>
      </div>
    </div>
  );
};

export default PublicDocs;
