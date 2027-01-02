# SyncFlow

Real-time collaborative Kanban workspace application built with Express, PostgreSQL (Prisma ORM), Socket.io, Next.js, and TanStack Query.

## Features

- **Authentication:** Register, login, logout, in-memory JWT access tokens, and rotating HttpOnly refresh cookies.
- **Workspaces & RBAC:** Create/manage workspaces, role-based access (`OWNER`, `ADMIN`, `MEMBER`), member role updates, removal/leaving, and token-based invites.
- **Kanban Boards:** Board, column, and task CRUD with fractional positioning and drag-and-drop (`@dnd-kit`).
- **Labels & Comments:** Color-coded board labels attached to tasks and task comment threads with author/admin RBAC.
- **Search & Filters:** Debounced keyword search plus priority, assignee, and label filters via `GET /tasks` (drag-and-drop pauses automatically while filtered).
- **Activity Feed:** Cursor-paginated activity logs at both workspace and board levels.
- **Real-Time & Presence:** Authenticated Socket.io rooms with `X-Socket-Id` self-echo suppression, multi-tab presence deduplication, live cache synchronization, and deferred refetching during active drags.

## Tech Stack

- **Server (`server/`):** Express 5, TypeScript, `@prisma/orm-postgres`, Zod 4, JWT, `bcryptjs`, Helmet, CORS, Socket.io.
- **Client (`client/`):** Next.js 16 (Turbopack), React 19, TypeScript, Tailwind CSS v4, shadcn/ui (`@base-ui/react`), TanStack Query v5, Axios, `@dnd-kit`, `socket.io-client`.

## Local Setup

### 1. Environment Variables

Copy the example files and fill in your local PostgreSQL connection string and JWT secrets:

```powershell
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env.local
```

### 2. Run Backend (`server/`)

```powershell
cd server
npm install
npm run contract:emit
npm run dev
```

Health check: `http://localhost:4000/api/health`

### 3. Run Frontend (`client/`)

```powershell
cd client
npm install
npm run dev
```

App URL: `http://localhost:3000`

## Production Build

```powershell
# Backend
cd server
npm run build
npm start

# Frontend
cd client
npm run build
npm start
```

## Deployment Notes

- Set distinct `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values in production (enforced by env validation).
- Set `CLIENT_URL` on the server to your deployed frontend origin (no trailing slash).
- If frontend and backend are on **different domains** (cross-site), set `COOKIE_SAME_SITE=none` on the server over HTTPS so the HttpOnly refresh cookie is sent on `/api/auth/refresh`.
- Point `NEXT_PUBLIC_API_URL` (ending in `/api`) and `NEXT_PUBLIC_SOCKET_URL` (server origin) on the client to the deployed backend.
