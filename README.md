# Orbit

Orbit is a shared task board for small teams. Create a workspace, add a project, and move tasks between columns. The interactive demo at `/demo` opens without an account. Demo changes live in the browser until you leave the page.

[Open Orbit](https://orbit-ten-gold.vercel.app/) · [Try the interactive board](https://orbit-ten-gold.vercel.app/demo)

![Orbit landing page and interactive board](docs/orbit-desktop.jpg)

## Stack

The client uses React, Vite, React Router, Tailwind, Framer Motion, dnd-kit, Recharts, Axios, and Zustand. The API uses Express, Mongoose, MongoDB, Socket.io, Zod, bcrypt, and JWTs. Cloudinary stores attachments, Nodemailer sends email, and the API calls Gemini for summaries and subtask suggestions.

## Run locally

Use Node.js 22 or later and a MongoDB instance. Run `npm ci` at the repository root. Copy `server/.env.example` to `server/.env`, set `MONGODB_URI`, and set a random `JWT_SECRET` at least 32 characters long. Run `npm run dev` and open http://localhost:5173. Optional SMTP settings are required for password-reset delivery.

For Docker, add a random `JWT_SECRET` to the root `.env` and run `docker compose up --build`. Open http://localhost:5173.

To seed a development database, set `SEED_PASSWORD` in `server/.env` and run `npm run seed`. Sign in as `maya@orbit.example` with the password you set. Re-running the seed keeps existing passwords and task edits.

Run `npm run lint`, `npm test`, and `npm run build` from the root. The Jest suite uses Supertest for auth and board endpoints and mocks the Gemini provider.

## Environment variables

- `MONGODB_URI` and `JWT_SECRET` configure the server database and token signing.
- `CLIENT_ORIGIN` defaults to `http://localhost:5173`. Set it to the exact public client origin in production.
- `PORT` defaults to `4000`.
- `SMTP_URL` and `MAIL_FROM` enable password resets and email invitations.
- `CLOUDINARY_URL` enables authenticated attachments.
- `GEMINI_API_KEY` and `GEMINI_MODEL` enable the two AI commands. Keep the key on the server.
- `SEED_PASSWORD` is only needed to seed a development database.
- `VITE_SOCKET_URL` is the public Render HTTPS origin used by the Vercel build and Socket.io.
- `ORBIT_API_TARGET` overrides the Vite development proxy when the API runs on a different host or port.

## API and live updates

Open [Swagger UI](http://localhost:4000/api/v1/docs/) or the [OpenAPI JSON](http://localhost:4000/api/v1/openapi.json). The board subscribes to project-scoped events and reloads the current search view when work changes.

```mermaid
flowchart LR
  Browser["React / Vite"] -->|"REST + refresh cookie"| API["Express"]
  Browser <-->|"Project updates and presence"| Socket["Socket.io"]
  API -->|"Mongoose"| Mongo[("MongoDB")]
  API -->|"Committed changes"| Socket
```

## Deployment checkpoint

Follow the [dashboard setup and live smoke-test checklist](docs/deployment.md) for the exact build commands and environment variables.

Keep the npm workspace root in the connected repository. Create the Atlas database and a database user scoped to Orbit. Add the Render service's outbound addresses to the Atlas access list. Use the Render Blueprint in `render.yaml` and set `MONGODB_URI` in Render. The Blueprint selects one free web service. Socket rooms and write queues currently live on that instance. [Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Atlas connection guide](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/)

Create a Vercel project with `client` as its Root Directory and Node.js 22. Set `VITE_SOCKET_URL` to the Render API's HTTPS origin without a trailing slash. Set `CLIENT_ORIGIN` in Render to the final Vercel origin. The Vercel rewrite keeps the auth cookie on the client origin. Socket.io connects directly to Render. [Vercel rewrite configuration](https://vercel.com/docs/project-configuration/vercel-ts)

Verify the Render health endpoint at `/api/v1/health`, then sign in on Vercel, reload to verify session renewal, and move a task while the same project is open in a second browser session.

## Verification

Local MongoDB smoke tests covered registration and token rotation, persisted task moves, two-client Socket.io updates and presence, invitations, role changes, comments, mentions, and analytics. The production landing page scored 100 in performance, accessibility, best practices, and SEO in local Lighthouse 13.6 mobile and desktop runs. Browser checks covered the 360px layout in both themes and cross-column keyboard dragging. A Lighthouse accessibility score does not establish WCAG conformance across the app.

Production smoke tests passed against Vercel, Render, and Atlas for authentication, persistence, invitations, two-client task and comment sync, presence, cursors, notifications, role enforcement, and analytics. Gemini, Cloudinary, and SMTP still require provider credentials. The Compose configuration was validated locally.
