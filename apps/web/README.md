# Ownpace Web Application

React-based web UI for Ownpace — **one app, both editions**
(ADR-0026): the managed edition serves it as its portal; the self-host
appliance serves the same app under `/ui` via the `build:selfhost` bundle.

## Features

- **Multi-tenant Dashboard**: Overview of all migrations and system status
- **Migration Wizard**: Step-by-step configuration for new migrations
- **Real-time Monitoring**: Track sync progress and view logs
- **Team Management**: Invite and manage team members
- **Responsive Design**: Works on desktop and mobile devices

## Tech Stack

- **React 19** with TypeScript
- **Vite** for fast development and building
- **React Query** for server state management
- **Zustand** for client state management
- **Tailwind CSS** for styling
- **react-router v8** for navigation (the `react-router` package — not
  `react-router-dom`, which v7+ folded in)
- **Axios** for HTTP requests
- **Lucide React** for icons

## Getting Started

### Prerequisites

- Node.js 26+
- pnpm package manager
- Running API server (see `apps/api`)

### Installation

1. **Install dependencies:**
```bash
pnpm install
```

2. **Configure environment:**
```bash
cp .env.example .env
```

3. **Start development server:**
```bash
pnpm dev
```

The application will be available at `http://localhost:3123` (the port is
set in `vite.config.ts`).

## Environment Variables

```bash
# Optional — where the API lives. Defaults to '/api' (same-origin), which is
# correct behind the compose stack and the appliance alike. An absolute address
# is for `pnpm dev` alone: the managed image refuses one when it is built,
# because the app's policy connects to its own origin and the sign-in host only
# (workplan 0158 D10).
VITE_API_URL=http://localhost:3001/api

# Set BY the build, not by you: `--mode selfhost` (the build:selfhost script)
# sets VITE_EDITION, which drives the edition split in src/services/edition.ts —
# the ONLY split the client is allowed (URLs + apply's success shape, ADR-0026).
VITE_EDITION=selfhost
```

## Project Structure

```
apps/web/
├── src/
│   ├── components/        # Reusable UI components
│   │   └── Layout.tsx    # Main application layout
│   ├── pages/            # Page components
│   │   ├── Dashboard.tsx / Mappings.tsx / CreateMapping.tsx
│   │   ├── MappingDetail.tsx   # per-mapping hub: the five operating links
│   │   ├── Confirm.tsx         # discovery counts + scope manifest + Start
│   │   ├── Deletions.tsx / Moves.tsx / Failures.tsx   # decision queues
│   │   ├── Verify.tsx / Finish.tsx                    # §20 gate + finish
│   │   ├── Billing.tsx / Tenants.tsx / Settings.tsx / Login.tsx
│   │   └── OperatorDashboard.tsx
│   ├── services/         # API services
│   │   ├── api.ts        # Axios client
│   │   └── mapping-service.ts
│   ├── stores/           # Zustand stores
│   │   ├── auth-store.ts
│   │   └── mapping-store.ts
│   ├── App.tsx           # Main app component
│   ├── index.css         # Tailwind styles
│   └── index.tsx         # Entry point
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.js
└── README.md
```

## Available Scripts

- `pnpm dev` - Start development server (port 3123)
- `pnpm build` - Build for production (managed portal)
- `pnpm build:selfhost` - Build the appliance bundle (`--base=/ui/`, output
  `dist-selfhost/`, `--mode selfhost`) — what the appliance serves at `/ui`
- `pnpm preview` - Preview production build
- `pnpm typecheck` - `tsc --noEmit`
- `pnpm lint` - Run ESLint
- `pnpm test` - Run tests (jsdom, part of the workspace unit gate)

## Key Components

### Dashboard
Overview page showing:
- Statistics (total, active, completed, error mappings)
- Recent activity
- Quick actions

### Migration Wizard
Multi-step wizard for creating new migrations:
1. **Source**: Select source system (IMAP, OAuth2, Graph)
2. **Target**: Select target system (JMAP, IMAP, CalDAV, etc.)
3. **Credentials**: Enter connection details
4. **Data Types**: Choose what to migrate (email, calendar, contacts, files)
5. **Schedule**: Set sync frequency
6. **Review**: Confirm and create

### Mappings List
View and manage all migrations:
- Filter by status
- Trigger manual sync
- View run history
- Edit or delete mappings

## Authentication

A JWT, in a cookie. **There is no email/password login endpoint.** On a managed
stack with an issuer (`VITE_OIDC_ISSUER`, `VITE_OIDC_CLIENT_ID`), *Sign in*
runs the authorization-code flow with PKCE against it (ADR-0042,
`src/services/oidc.ts`), and the app keeps the issuer's ID token. On a stack
without one, the Login screen takes a pasted token (the managed demo seed
prints demo owner tokens). Either way the page hands the token to the API
once (`POST /api/session`, `src/services/session.ts`), which answers with a
cookie no script can read, and keeps nothing itself: the browser sends the
cookie with every request to the app's own origin (workplan 0158 T2). The link
pages' client sends none (`src/services/link-client.ts`). Authorization
is decided server-side by the tenant-membership gate (role from the
`tenant_member` row, never the token — 0020 T1).

## State Management

### Server State (React Query)
- Automatic caching and deduplication
- Background refetching
- Optimistic updates
- Error handling

### Client State (Zustand)
- Authentication state
- Mapping selection
- UI state

## Styling

The app uses Tailwind CSS with a custom design system:
- Custom color palette (primary, success, warning, danger)
- Component classes (btn, card, input, badge)
- Responsive design (mobile-first)
- Dark mode support

## Development Guidelines

### Component Structure
```tsx
import React from 'react';

interface Props {
  // Define props
}

const Component: React.FC<Props> = ({ prop1, prop2 }) => {
  // Component logic
  
  return (
    // JSX
  );
};

export default Component;
```

### API Calls
```tsx
import { useQuery, useMutation } from '@tanstack/react-query';
import { mappingApi } from '../services/mapping-service';

const MyComponent = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['mappings'],
    queryFn: mappingApi.list,
  });

  const mutation = useMutation({
    mutationFn: mappingApi.create,
    onSuccess: () => {
      // Handle success
    },
  });

  // Use data and mutation
};
```

### State Management
```tsx
import { useAuthStore } from '../stores/auth-store';

const MyComponent = () => {
  const { isAuthenticated, user, logout } = useAuthStore();
  
  // Use state
};
```

## Testing

```bash
pnpm test    # jsdom suites; also part of the root workspace unit gate
```

## Production Deployment

### Build
```bash
pnpm build
```

This creates optimized static files in `dist/`.

### Serve
```bash
pnpm preview
```

### Docker / compose

The managed compose stack builds and serves it (`deploy/compose/managed.yml`);
the appliance image runs `build:selfhost` and serves the bundle at `/ui`.

On managed, the image's nginx (`nginx.conf.template`) proxies `/api/` to the
API and serves every other address with a Content-Security-Policy and four
more headers: HSTS, `nosniff`, `X-Frame-Options: DENY` and
`Referrer-Policy: no-referrer` (workplan 0158). The policy runs the bundle's
own scripts and styles only, no inline code and no `eval`, and lets the page
connect to its own origin and the sign-in host, which the image takes from the
`VITE_OIDC_ISSUER` build argument. So code that needs anything more (an inline
script or style element, another host, a frame, a worker, `eval`) fails in the
browser. The image also refuses a `VITE_API_URL` that is not a path, and an
issuer with a path.
`test/ui/managed-ui.ui.test.ts` serves the build with the template's headers
and fails on a violation. Zod's own probe for `eval` is switched off at the
entry (`src/zod-without-eval.ts`). The appliance sends the same policy without
the sign-in host, on every answer it makes, and no HSTS (0158 T3,
`apps/selfhost/src/what-a-browser-may-do.ts`).

It serves the build's files as the appliance does (workplan 0145). A file under
`/assets/` is named by its contents, so a browser keeps it for a year, and a
name that is gone is a 404, never the page. The page and `version.json` are
asked again every time. So a visit after a deploy gets the new build, and a tab
left open across one is told that the file it wants is gone. The app then says
so: every part that is loaded on its own goes through `lazyPart`
(`src/components/lazy-part.tsx`), which puts a `FaultBoundary` around it, and
one more stands around the app. The files go out compressed (gzip), and nothing
from `/api/` does: an answer that holds a secret beside something a stranger
chose would give the secret away by its size (BREACH).
`scripts/a-tab-left-open-across-a-deploy.unit.test.ts` holds the serving.

Its logs keep a grant or view link out, except in a critical line (workplan
0108). The access log writes the link as `:link` and a query as `?...`. The
error log writes critical errors only (`error_log stderr crit;`): nginx ends
every error line with the raw request line, the upstream's address and the
Referer, and cannot redact them. A critical line (an unreadable file, a full
disk, no memory, no connections or descriptors left) is still written whole,
link included. So a 502, 504 or 413 shows in the access log with its status.
The reason is in the API's own log when the API itself failed, and in
`docker compose ps api` when the API is down. A 413 is nginx's own refusal of
a body above 8 MB, before the API sees it, and its size is no longer logged.
When nginx refuses the API's answer, or cannot reach a healthy API, no log says
why (`docs/incident-runbook.md`, the API row). nginx's own lines (starting,
stopping, a config it refuses) still reach the container log at the image's
level.

## Browser Support

- Chrome/Edge (latest 2 versions)
- Firefox (latest 2 versions)
- Safari (latest 2 versions)
- Mobile Safari (iOS 16.4+ — the floor of both Vite 8's default `build.target` (`baseline-widely-available`; `vite.config.ts` sets none) and Tailwind CSS v4's output, which relies on `@property`)
- Chrome Mobile (latest 2 versions)

## Contributing

1. Create a feature branch
2. Make your changes
3. Run `pnpm lint` and `pnpm test`
4. Submit a pull request

## License

Apache-2.0

---

*This web application is part of Ownpace, an open-source project for sovereign email/data migration.*
