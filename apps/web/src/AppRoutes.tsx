// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The route table, extracted from App.tsx so tests can mount it in a
 * MemoryRouter (0034 T5) — App.tsx keeps the providers and BrowserRouter.
 *
 * Wrong-edition URLs redirect to the edition's home instead of mounting
 * screens that error against APIs that are not there. Before this, a typed
 * `/mappings/new` on the appliance mounted the managed creation wizard on the
 * edition whose config is read-only BY DESIGN (standing decision 6), and a
 * typed `/deletions` on managed mounted its query with no mappingId and
 * rendered an internal exception ("The managed edition needs a mappingId…")
 * as if it were an operator-facing error. Per-mapping routes stay shared —
 * they are real in both editions.
 */
import React from 'react';
import { Routes, Route, Navigate, useLocation, useMatch, useNavigate, useSearchParams } from 'react-router';
import { useAuthStore } from './stores/auth-store.ts';
import { useSignedIn } from './stores/signed-in.ts';
import { keepThePageAskedFor } from './services/sign-in-ended.ts';
import Layout from './components/Layout.tsx';
import AcceptanceGate from './components/AcceptanceGate.tsx';
import SomebodyElse from './components/SomebodyElse.tsx';
import WhoIsSignedIn from './components/WhoIsSignedIn.tsx';
import { lazyPart } from './components/lazy-part.tsx';
import Mappings from './pages/Mappings.tsx';
import Person from './pages/Person.tsx';
import PersonReport from './pages/PersonReport.tsx';
import StartMigration from './pages/StartMigration.tsx';
import MappingDetail from './pages/MappingDetail.tsx';
import ConfirmMapping from './pages/ConfirmMapping.tsx';
import Tenants from './pages/Tenants.tsx';
import Login from './pages/Login.tsx';
import RequestAccess from './pages/RequestAccess.tsx';
import CodeDoor from './pages/CodeDoor.tsx';
import Grant from './pages/Grant.tsx';
import PersonGrantOnePage, { ONE_PAGE_ROUTE } from './pages/PersonGrantOnePage.tsx';
import View from './pages/View.tsx';
import { ONE_LINK_ROUTES } from './pages/OneLink.tsx';
import AuthCallback from './pages/AuthCallback.tsx';
import AccessRequests from './pages/AccessRequests.tsx';
import RedirectUris from './pages/RedirectUris.tsx';
import {
  SupportTenants,
  SupportTenantDetail,
  SupportMigrationDetail,
  SupportRetainedInvoices,
  SupportMoneyToGiveBack,
  SupportLog,
  ApplianceLog,
} from './pages/Support.tsx';
import Invitations from './pages/Invitations.tsx';
import Give from './pages/Give.tsx';
import Gifts from './pages/Gifts.tsx';
import Decisions from './pages/Decisions.tsx';
import Deletions from './pages/Deletions.tsx';
import Moves from './pages/Moves.tsx';
import Connections from './pages/Connections.tsx';
import Docs from './pages/Docs.tsx';
import PublicDocs from './pages/PublicDocs.tsx';
import ReportProblem from './pages/ReportProblem.tsx';
import Conditions from './pages/Conditions.tsx';
import Setup from './pages/Setup.tsx';
import Sharing from './pages/Sharing.tsx';
import WhoWrites from './pages/WhoWrites.tsx';
import WhoWritesOverview from './pages/WhoWritesOverview.tsx';
import Failures from './pages/Failures.tsx';
import Verify from './pages/Verify.tsx';
import Confirmed from './pages/Confirmed.tsx';
import Report from './pages/Report.tsx';
import Finish from './pages/Finish.tsx';
import Confirm from './pages/Confirm.tsx';
import { isSelfHost } from './services/edition.ts';
import { fetchMeSignedIn, letGoOfARequestThatFailed } from './services/session.ts';
import { EnglishOnly, useT } from './i18n/index.tsx';
import NotFound from './pages/NotFound.tsx';

/**
 * The billing screen, and only on the edition that bills (ADR-0036).
 *
 * `ManagedOnly` below already refuses to RENDER it on the appliance, which is
 * the correct behaviour and was never the problem. A static import is a
 * build-time fact, not a runtime one: the screen and its Mollie-shaped API
 * client went into the appliance's bundle either way, and shipping the payment
 * UI of a service the appliance's owner is not a customer of is exactly the
 * contamination this boundary exists to stop.
 *
 * The comparison is against a literal — Vite's `define` substitutes
 * `import.meta.env.VITE_EDITION` at build time (see vite.config.ts), so on the
 * self-host build this whole expression folds to `null`, the dynamic import
 * becomes unreachable, and Rollup emits no chunk for it at all. Using
 * `isSelfHost()` here instead would read the same flag and be correct at
 * runtime, but a function call is opaque to the bundler and the chunk would
 * ship regardless — which is the entire difference this is written for.
 *
 * `lazyPart` says so when the file is gone, as it is for a tab left open across
 * a deploy: until 2026-12-23 that was a blank page (workplan 0145).
 */
const Billing =
  import.meta.env.VITE_EDITION === 'selfhost'
    ? null
    : lazyPart(() => import('./pages/Billing.tsx'), { page: 'billing.title', loading: BillingLoading });

/**
 * What Billing's route shows while its chunk arrives: the page's title and a
 * spinner that is heard as well as seen, as Billing's own loading state draws
 * them. The fallback was `null`, and the bar's name on /billing is a line of
 * text (`Layout`'s OWN_H1_PREFIXES), so the page had no heading for that
 * moment (the UX sweep's follow-up, workplan 0159 §6 item 2).
 */
function BillingLoading(): React.ReactElement {
  const t = useT();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">{t('billing.title')}</h1>
      <div role="status" className="flex items-center justify-center h-64">
        <div aria-hidden="true" className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <span className="sr-only">{t('common.loading')}</span>
      </div>
    </div>
  );
}

// Protected route component
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Signed in, or the self-host appliance, which has no accounts to
  // authenticate against: `stores/signed-in.ts` says why, and is the one
  // reading of it, so the guides below cannot open for anybody this sends to
  // the login form, or the other way round.
  const signedIn = useSignedIn();
  // Whether these pages were opened while nobody was signed in: a mail's link
  // on a phone that never was, say. Read once, as they open. Somebody who was
  // signed in here and no longer is has signed out, or their sign-in ended,
  // and each of those has its own say about the page (`sign-in-ended.ts`).
  const [openedSignedOut] = React.useState(!signedIn);
  const { pathname, search, hash } = useLocation();
  if (!signedIn) {
    return <ToTheSignInPage asked={openedSignedOut ? `${pathname}${search}${hash}` : null} />;
  }

  // And still signed in as whoever opened it: another tab of this browser may
  // have signed somebody else in since.
  return <SomebodyElse>{children}</SomebodyElse>;
};

/**
 * To the sign-in page, keeping the page that was asked for first (workplan
 * 0189, F32). A mail's link opened where nobody was signed in went there
 * without a word and ended on the list of migrations, so the one next step a
 * mail names broke as it was taken. Kept before the address changes, and in
 * one effect with the change, so that the order is this file's and not the
 * renderer's.
 */
const ToTheSignInPage: React.FC<{ asked: string | null }> = ({ asked }) => {
  const navigate = useNavigate();
  React.useEffect(() => {
    if (asked !== null) keepThePageAskedFor(asked);
    void navigate('/login', { replace: true });
  }, [asked, navigate]);
  return null;
};

/**
 * AN INVITATION IS ASKED FIRST, WHICHEVER PAGE OPENS (workplan 0099; 2026-12-24).
 *
 * Whoever is invited, and in no organisation yet, is sent to the invitation by
 * the API's refusal of what a page asks (`onInvitationUnanswered` in `api.ts`).
 * Team, Billing, the setup checklist and the guides ask nothing that is
 * refused that way, so from those nothing led there. So this asks, once as the
 * signed-in tree opens, where somebody in no organisation belongs. The page is
 * shown meanwhile, and a read that fails changes nothing on it.
 *
 * Out on purpose: a platform operator, who belongs to no organisation by
 * design; whoever is in one already, whose pages work and who was asked at
 * sign-in; the appliance, where nobody signs in; and what is outside this
 * tree: the sign-in, the doors of a code and of a request, the pages a link
 * opens, a guide read without a session, and the invitation itself.
 */
const InvitationFirst: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, operator, tenantCount, belongsNow } = useAuthStore();
  const nowhere = isAuthenticated && !operator && tenantCount === 0;
  const [invited, setInvited] = React.useState(false);
  React.useEffect(() => {
    if (!nowhere) return;
    void fetchMeSignedIn()
      .then((me) => {
        belongsNow(me);
        setInvited((me.invitations ?? []).length > 0);
      })
      // A read that fails changes nothing on the page. Anything else is ours, and is thrown.
      .catch(letGoOfARequestThatFailed);
  }, [nowhere, belongsNow]);
  return nowhere && invited ? <Navigate to="/invitations" replace /> : <>{children}</>;
};

/** The guides' addresses: the `docs` and `docs/:slug` routes in the signed-in tree below. */
const GUIDES = '/docs/*';

/**
 * THE GUIDES ANSWER EVERYBODY (workplan 0152; the owner, 2026-10-04: *"Guide
 * links on the Leaving pages: yes, make public"*).
 *
 * The site's *Leaving …* pages link a guide section for each limit they name,
 * `/docs/google#gmail` and the like, and the person reading them has no
 * account yet. So this decides the guides' frame. With a session, it is the
 * signed-in tree, exactly as for every other page. Without one, a guide is
 * drawn in `PublicDocs`, the front door's look (0152 T9), where it used to be
 * the sign-in page. Every other address in the tree still sends a visitor
 * without a session to sign in, through `ProtectedRoute`.
 *
 * Decided here rather than by routing the guides apart, for two reasons: one
 * route per address, and the layout stays mounted while a signed-in reader
 * moves between a guide and any other page, as it always has. The appliance
 * has nobody to sign in, so its guides keep its layout.
 */
const GuidesForEverybody: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const signedIn = useSignedIn();
  const guide = useMatch(GUIDES) !== null;
  return !signedIn && guide ? <PublicDocs /> : <>{children}</>;
};

/** A managed-only screen; the appliance lands on its own home instead. */
const ManagedOnly: React.FC<{ children: React.ReactNode }> = ({ children }) =>
  isSelfHost() ? <Navigate to="/confirm" replace /> : <>{children}</>;

/** An appliance-only screen; managed lands on its own home instead. */
const SelfhostOnly: React.FC<{ children: React.ReactNode }> = ({ children }) =>
  isSelfHost() ? <>{children}</> : <Navigate to="/mappings" replace />;

/**
 * THE WIZARD'S OLD ADDRESS (0153 D5; the owner, 2026-10-04: *"go with the
 * recommendations"*). The four-step wizard retired once *Start a migration*
 * reached every card (`every-card-through-start-a-migration.unit.test.tsx`).
 * A bookmark, a guide or an old mail's link to `/mappings/new` lands on the
 * flow, for the same person where it named one.
 */
const ToStartAMigration: React.FC = () => {
  const [params] = useSearchParams();
  const person = params.get('person');
  return <Navigate to={person ? `/start?person=${encodeURIComponent(person)}` : '/start'} replace />;
};

/**
 * WHERE `/` GOES, and the third door onto the same trap.
 *
 * This sent every signed-in managed session to `/dashboard`, which is
 * tenant-scoped. A platform operator belongs to no organisation by design
 * (0093 T6/T7), so for them that is a screen whose first request is refused —
 * and since the membership 403 no longer ends their session, they now sit on a
 * broken dashboard instead of being bounced to a login page. Reported the day
 * the fix shipped: "I need to manually go to the access requests url."
 *
 * `AuthCallback` and `Login` already choose this landing, and both were fixed.
 * This one was missed, and it is the door somebody uses EVERY DAY — the other
 * two only run at the moment of signing in. A returning session, a bookmark on
 * the bare host, a click on the product's own logo: all of them land here.
 *
 * The same axis the nav uses, and deliberately the same expression: an
 * operator with no organisation goes to the queue they came for; everybody
 * else goes to Migrations. Nought is the only value that means "nowhere
 * yet" — several organisations with none chosen is not this function's
 * problem to solve, and they land on Migrations with everybody else.
 *
 * MIGRATIONS IS THE LANDING PAGE (0153 T3 (b), the owner's D7, 2026-09-28).
 * It was the Dashboard, whose tiles counted what the Migrations page now
 * says in its top line; `Login`, `AuthCallback` and `Invitations` land there
 * too.
 */
const Landing: React.FC = () => {
  const { operator, tenantCount } = useAuthStore();
  if (isSelfHost()) return <Navigate to="/confirm" replace />;
  if (tenantCount === 0 && operator) return <Navigate to="/access-requests" replace />;
  return <Navigate to="/mappings" replace />;
};

const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <ManagedOnly>
            <Login />
          </ManagedOnly>
        }
      />
      {/* Where the identity provider sends the browser back (ADR-0042). Public
          by necessity: the whole point is that the session does not exist yet.
          The path must match the redirect URI `setup-zitadel.sh` registers. */}
      <Route
        path="/auth/callback"
        element={
          <ManagedOnly>
            <AuthCallback />
          </ManagedOnly>
        }
      />
      {/* Public, and the only other route outside ProtectedRoute: somebody
          asking for an account has no account to authenticate with. The
          website's call to action links here (workplan 0093 T3). */}
      <Route
        path="/request-access"
        element={
          <ManagedOnly>
            <RequestAccess />
          </ManagedOnly>
        }
      />
      {/* The door of a code (workplan 0177 T1): the address a card prints,
          `/code`, which reads the same in both languages (D9), and a link's,
          with the code after a `#` (D2). Public for the request page's
          reason: the person has no account yet. */}
      <Route
        path="/code"
        element={
          <ManagedOnly>
            <CodeDoor />
          </ManagedOnly>
        }
      />
      {/* The address cards printed before 0177 (workplan 0172), and the
          site's link until it says `/code`: the same door. */}
      <Route
        path="/redeem"
        element={
          <ManagedOnly>
            <CodeDoor />
          </ManagedOnly>
        }
      />
      {/* Public by design, and outside the chrome (workplan 0108 T4, ADR-0035).
          The person here is being MIGRATED, not signed up: they will never have
          an Ownpace account, so authenticating them is not something that could
          be arranged — the link in the path is the whole credential, verified
          server-side. `:link` is one segment carrying `<id>.<secret>`; a dot is
          an ordinary path character, so it needs no escaping in the pattern. */}
      <Route
        path="/grant/:link"
        element={
          <ManagedOnly>
            <Grant />
          </ManagedOnly>
        }
      />
      {/* A person's link, everything its steps say on one page, which prints
          (workplan 0176 D15 (a)). Under the link's own address for the same
          reasons: public, outside the chrome, and the link is the credential,
          which the web server's log writes as `:link` here too. */}
      <Route
        path={ONE_PAGE_ROUTE}
        element={
          <ManagedOnly>
            <PersonGrantOnePage />
          </ManagedOnly>
        }
      />
      {/* The link's second lifetime (workplan 0122, ADR-0035): their own
          progress. Public and outside the chrome for exactly the reasons above
          — and `view` rather than `grant` in the path because the API refuses a
          token whose purpose does not match, so the two addresses are what keep
          a single-use credential out of a ninety-day page. */}
      <Route
        path="/view/:link"
        element={
          <ManagedOnly>
            <View />
          </ManagedOnly>
        }
      />
      {/* ONE LINK FOR THE WHOLE JOURNEY (ADR-0035, amended 2026-11-26; workplan
          0176 T4): one address that asks while an account waits and is the
          person's progress page before and after, its progress half by name,
          and everything its steps say on one page. Public and outside the
          chrome, as the two older pages above are, which stay for the links
          sent before. */}
      {ONE_LINK_ROUTES.map((route) => (
        <Route key={route.path} path={route.path} element={<ManagedOnly>{route.element}</ManagedOnly>} />
      ))}
      {/* Outside Layout on purpose (workplan 0099). Somebody answering an
          invitation belongs to no organisation yet, so the sidebar's every link
          would 403 — and the nav would be inviting them into a product they
          have not agreed to join. It is inside ProtectedRoute because answering
          needs a subject and a verified email. */}
      <Route
        path="/invitations"
        element={
          <ManagedOnly>
            <WhoIsSignedIn>
              <ProtectedRoute>
                <Invitations />
              </ProtectedRoute>
            </WhoIsSignedIn>
          </ManagedOnly>
        }
      />
      {/* Every signed-in page, behind the texts (workplan 0139 T3): while
          `GET /api/me` says acceptance is due, the acceptance screen stands in
          front of whichever page was asked for. The invitation screen above is
          outside it, because joining comes first and acceptance is per
          organisation; the appliance never asks. And the guides, which answer
          a visitor without a session too, in the front door's look and with
          no texts to accept (`GuidesForEverybody`, 0152). Before any of them,
          who is signed in: a page loaded again asks the server
          (`WhoIsSignedIn`, 0189 T18). */}
      <Route
        path="/"
        element={
          <WhoIsSignedIn>
            <GuidesForEverybody>
              <ProtectedRoute>
                <InvitationFirst>
                  <AcceptanceGate>
                    <Layout />
                  </AcceptanceGate>
                </InvitationFirst>
              </ProtectedRoute>
            </GuidesForEverybody>
          </WhoIsSignedIn>
        }
      >
        <Route index element={<Landing />} />
        {/*
          Review & confirm. The appliance's landing screen (ADR-0026): it
          replaced the hand-rolled HTML page that used to be its only UI, so
          the appliance now runs one UI technology instead of two. Managed
          reaches the same idea through the create-mapping wizard, which is
          a different flow over the same presentational pieces.
        */}
        <Route
          path="confirm"
          element={
            <SelfhostOnly>
              <Confirm />
            </SelfhostOnly>
          }
        />
        {/* The Dashboard went (0153 T3 (b), the owner's D7: *"yes and
            yes"*): Migrations is the landing page, and its top line says
            what the tiles said. The address stays, so a bookmark or an old
            mail's link still lands somewhere. */}
        <Route
          path="dashboard"
          element={
            <ManagedOnly>
              <Navigate to="/mappings" replace />
            </ManagedOnly>
          }
        />
        <Route
          path="mappings"
          element={
            <ManagedOnly>
              <Mappings />
            </ManagedOnly>
          }
        />
        {/* A page per person (0153 T5). `/people`, not `/moves`: that is the
            appliance's moved-items queue. Both editions: the appliance shows
            its one implicit person here, and lands here once every migration
            has started (0153 T8). Its list and create screens stay managed. */}
        <Route path="people/:personId" element={<Person />} />
        {/* A person's report: each migration's, one section each (0154 T5). */}
        <Route path="people/:personId/report" element={<PersonReport />} />
        {/* Start a migration (0153 T4): who, from where, what, to where.
            Managed only, as the wizard it replaced was, for the same reason:
            it creates migrations through the managed /api, and the
            appliance's config comes from its config DIRECTORY by design
            (standing decision 6). */}
        <Route
          path="start"
          element={
            <ManagedOnly>
              <StartMigration />
            </ManagedOnly>
          }
        />
        {/* The creation wizard's address (0153 D5): it retired, and the
            address leads to the flow, managed-only as both always were. */}
        <Route
          path="mappings/new"
          element={
            <ManagedOnly>
              <ToStartAMigration />
            </ManagedOnly>
          }
        />
        {/* The green light at a real URL (0037 T2): managed-only, since it
            drives the managed discover/start API, and the appliance's own
            /confirm is that edition's equivalent, which is exactly where
            ManagedOnly redirects it. */}
        <Route
          path="mappings/:mappingId/confirm"
          element={
            <ManagedOnly>
              <ConfirmMapping />
            </ManagedOnly>
          }
        />
        <Route path="mappings/:id" element={<MappingDetail />} />
        {/*
          The §11.2 decision queues — the operating surface (ADR-0026).

          Two mount points on purpose, because the two editions scope them
          differently (see `queuePath()`). The appliance answers for every
          configured mapping, so its screens live at the top level. A managed
          tenant reaches the same screens per-mapping. The SCREENS are
          identical — only the URL they read from differs, which is exactly
          why the FLAT forms are appliance-only: on managed they would mount
          queries that cannot name a mapping.
        */}
        {/* The §11.1 drift decision queue (0028 T1) — TENANT-level, one
            mount in both editions: a new mailbox belongs to no mapping. */}
        <Route path="decisions" element={<Decisions />} />
        <Route
          path="deletions"
          element={
            <SelfhostOnly>
              <Deletions />
            </SelfhostOnly>
          }
        />
        <Route
          path="moves"
          element={
            <SelfhostOnly>
              <Moves />
            </SelfhostOnly>
          }
        />
        <Route
          path="failures"
          element={
            <SelfhostOnly>
              <Failures />
            </SelfhostOnly>
          }
        />
        {/* The owner's log (0129 D5: "same page" as the managed operator's).
            Appliance only: managed has no `/log`, its log is under Support. */}
        <Route
          path="log"
          element={
            <SelfhostOnly>
              <ApplianceLog />
            </SelfhostOnly>
          }
        />
        <Route path="mappings/:mappingId/deletions" element={<Deletions />} />
        <Route path="mappings/:mappingId/moves" element={<Moves />} />
        <Route path="mappings/:mappingId/failures" element={<Failures />} />
        {/* The sharing checklist (ADR-0032): per-mapping in BOTH editions —
            the queue's rows live in the ledger either way. */}
        <Route path="mappings/:mappingId/sharing" element={<Sharing />} />
        {/* Who still writes to a mailbox (ADR-0056; workplan 0188):
            per-mapping in both editions, and the server refuses it where the
            list is switched off or the mailbox is somebody else's. */}
        <Route path="mappings/:mappingId/who-writes" element={<WhoWrites />} />
        {/* The menu's page for it: the mailboxes a list can be made for, one
            mount in both editions (0188 §6.5). It reads the overview alone,
            which answers `enabled: false` where the list is switched off. */}
        <Route path="who-writes" element={<WhoWritesOverview />} />
        {/* A list made from an account that is in no migration (0188 §12):
            the same page, under the menu's page, since there is no migration
            to stand under. The server refuses it wherever it is not on. */}
        <Route path="who-writes/accounts/:accountId" element={<WhoWrites />} />
        {/* The platform-side prerequisites, per provider (workplan 0061). */}
        {/* Without a provider the page ASKS which one (workplan 0068); the
            nav used to link straight to Box for everybody. */}
        <Route path="setup" element={<Setup />} />
        <Route path="setup/:side/:provider" element={<Setup />} />
        {/* Connections as first-class, testable things (workplan 0062). */}
        <Route path="connections" element={<Connections />} />
        {/* The repo's setup guides, in the app — the references in
            wizard panels and refusals are links here (workplan 0063). On
            managed they also answer a visitor without a session, so the
            site's Leaving pages can link a section: `GuidesForEverybody`
            above draws them in `PublicDocs` then (0152, 2026-10-04). */}
        <Route path="docs" element={<Docs />} />
        <Route path="docs/:slug" element={<Docs />} />
        {/* "Report a problem" (workplan 0130): managed only for now. The
            appliance has no report route, and its form waits for an owner
            who points it at a helpdesk of their own. */}
        <Route
          path="report"
          element={
            <ManagedOnly>
              <ReportProblem />
            </ManagedOnly>
          }
        />
        {/* *Privacy and conditions* (workplan 0189 T6, F5): what a person
            accepted, and when. Managed only: the appliance asks for no yes. */}
        <Route
          path="conditions"
          element={
            <ManagedOnly>
              <Conditions />
            </ManagedOnly>
          }
        />
        {/* The §20 gate and the end of the shadow sync. Verify has the
            same two mount points as the queues and for the same reason:
            the appliance scans every configured mapping in one run, a
            managed run is per-mapping (workplan 0017 T3). */}
        <Route
          path="verify"
          element={
            <SelfhostOnly>
              <Verify />
            </SelfhostOnly>
          }
        />
        <Route path="mappings/:mappingId/verify" element={<Verify />} />
        {/* D10's confirmed list (workplan 0117 T2). Two mount points, same
            split as the queues and Verify: the appliance answers for every
            configured mapping at its flat URL, managed for the one its path
            names. */}
        <Route
          path="confirmed"
          element={
            <SelfhostOnly>
              <Confirmed />
            </SelfhostOnly>
          }
        />
        <Route path="mappings/:mappingId/confirmed" element={<Confirmed />} />
        {/* The report of what arrived, as a page (0154 T5), on both editions:
            the completion report is per migration on both. */}
        <Route path="mappings/:mappingId/report" element={<Report />} />
        <Route
          path="finish"
          element={
            <SelfhostOnly>
              <Finish />
            </SelfhostOnly>
          }
        />
        <Route path="mappings/:mappingId/finish" element={<Finish />} />
        <Route
          path="tenants"
          element={
            <ManagedOnly>
              <Tenants />
            </ManagedOnly>
          }
        />
        {/* Recommend someone (workplans 0172, 0177): a member's own card. Managed only —
            the appliance has nobody to let in. */}
        <Route
          path="give"
          element={
            <ManagedOnly>
              <Give />
            </ManagedOnly>
          }
        />
        {/* The operator's screens below are in English whatever the app's
            language (EnglishOnly; ADR-0013, amended 2026-10-11). */}
        {/* The access queue (workplan 0093 T7). Managed only — the appliance
            has one owner and nobody to let in — and deliberately NOT gated on
            being an operator: the nav hides it from everybody else, and a typed
            URL reaches it and shows an empty queue, because the rows are
            invisible to anybody migration 0005's policies do not name. Gating
            it here would be a second, weaker copy of a rule the database
            already enforces, and the weaker copy is the one that rots. */}
        <Route
          path="access-requests"
          element={
            <ManagedOnly>
              <EnglishOnly>
                <AccessRequests />
              </EnglishOnly>
            </ManagedOnly>
          }
        />
        {/* The operator's support surface (workplan 0110 T4). Managed only —
            the appliance has one owner, who is the person these screens would
            be about — and, like the access queue, deliberately NOT gated on
            being an operator here: the nav hides it from everybody else, and a
            typed URL reaches it and shows nothing, because to the database
            that is what the rows are. Gating it here would be a second, weaker
            copy of a rule the database already enforces. */}
        {/* The operator's gifts (workplan 0172), on the access queue's terms:
            not gated here, because migration 0065's policies are the rule. */}
        <Route
          path="gifts"
          element={
            <ManagedOnly>
              <EnglishOnly>
                <Gifts />
              </EnglishOnly>
            </ManagedOnly>
          }
        />
        <Route
          path="support"
          element={
            <ManagedOnly>
              <EnglishOnly>
                <SupportTenants />
              </EnglishOnly>
            </ManagedOnly>
          }
        />
        {/* Every address this deployment needs registered elsewhere
            (2026-09-01). Managed only — an appliance registers its own client
            and has its own answer — and, like the two above, NOT gated on
            being an operator here: the nav hides it, and a typed URL reaches a
            list of addresses that are public by construction. */}
        <Route
          path="redirect-uris"
          element={
            <ManagedOnly>
              <EnglishOnly>
                <RedirectUris />
              </EnglishOnly>
            </ManagedOnly>
          }
        />
        <Route
          path="support/tenants/:tenantId"
          element={
            <ManagedOnly>
              <EnglishOnly>
                <SupportTenantDetail />
              </EnglishOnly>
            </ManagedOnly>
          }
        />
        <Route
          path="support/migrations/:mappingId"
          element={
            <ManagedOnly>
              <EnglishOnly>
                <SupportMigrationDetail />
              </EnglishOnly>
            </ManagedOnly>
          }
        />
        {/* Not under `support/tenants/`, because it is not about a tenant: the
            organisations it concerns have been erased and only a hash of their
            id survives. Same non-gating as the screens above — the view's own
            predicate is the rule, and a typed URL shows an empty table. */}
        <Route
          path="support/retained-invoices"
          element={
            <ManagedOnly>
              <EnglishOnly>
                <SupportRetainedInvoices />
              </EnglishOnly>
            </ManagedOnly>
          }
        />
        {/* Money to give back (0111; the owner, 2026-10-11). Not about one
            tenant: every customer's credit notes the operator pays back by
            hand. The view's own predicate is the rule, as above. */}
        <Route
          path="support/money-to-give-back"
          element={
            <ManagedOnly>
              <EnglishOnly>
                <SupportMoneyToGiveBack />
              </EnglishOnly>
            </ManagedOnly>
          }
        />
        {/* The log (0129 T2), across every organisation or filtered to one.
            The same non-gating: `support_log`'s own predicate is the rule. */}
        <Route
          path="support/log"
          element={
            <ManagedOnly>
              <EnglishOnly>
                <SupportLog />
              </EnglishOnly>
            </ManagedOnly>
          }
        />
        <Route
          path="billing"
          element={
            <ManagedOnly>
              {Billing ? <Billing /> : null}
            </ManagedOnly>
          }
        />
      </Route>
      {/*
        THE LAST ROUTE, AND IT MUST STAY LAST — and OUTSIDE ProtectedRoute.
        Without it, react-router matched nothing for an unknown path and
        rendered NOTHING: nginx's SPA fallback had already answered HTTP 200, so
        `/blabla` was a blank white page that every monitor read as success.

        It lived INSIDE the layout for exactly one day, on the reasoning that a
        person who mistyped a path is still signed in and should keep their
        navigation. That was wrong in the case that actually happens: the
        subtree is wrapped in ProtectedRoute, so a signed-OUT visitor was sent
        to /login before NotFound could render, and a wrong address looked like
        an expired session. Reported from the live test host — `/blabla` came
        back as `/login`.

        Out here it answers everybody, signed in or not. The cost is that a
        signed-in visitor sees it without the nav chrome, which is a fair trade
        for a page whose whole job is to say "this address is not a page" and
        offer one link back.
      */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default AppRoutes;
