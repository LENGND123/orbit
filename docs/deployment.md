# Deploy Orbit

Use the `main` branch of `LENGND123/orbit`. Set up Atlas first, then create the Render web service and the Vercel project. Finish by setting the final Vercel origin in Render.

## 1. MongoDB Atlas

1. Create an Atlas project and a cluster. For an initial smoke test, a Free cluster is sufficient. Pick a region close to your intended Render region.
2. Open **Database Access** and create a database user named `orbit_app` with a strong password and the `readWrite` role scoped to the `orbit` database. Use a dedicated database user.
3. In **Network Access**, add the outbound CIDR ranges for your Render service once you have created it. On Render, open the service and select **Connect → Outbound**. Add each listed range to Atlas.
4. In Atlas, open the cluster's **Connect → Drivers** and select Node.js. Copy the `mongodb+srv://` URI, replace the credentials with those of `orbit_app`, and put `orbit` after the host and before the `?`. URL-encode special characters in the username or password. Keep the URI for Render's `MONGODB_URI`.

[Atlas connection guide](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/) · [Render outbound IP addresses](https://render.com/docs/outbound-ip-addresses)

## 2. Render API

Create a **Web Service** from the GitHub repository. Use these fields.

- **Branch** `main`
- **Runtime** Node
- **Root Directory** Leave blank so commands run from the repository root and use the shared lockfile.
- **Build Command** `npm ci --omit=dev -w server`
- **Start Command** `npm run start -w server`
- **Health Check Path** `/api/v1/health`
- **Instances** One. The current Socket.io rooms and write queue run in memory on that instance.

Add these environment variables in **Environment**.

- `NODE_VERSION=22.x`
- `NODE_ENV=production`
- `MONGODB_URI` with the Atlas URI from step 1.
- `JWT_SECRET` with a randomly generated value at least 32 characters long. For example, run `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` locally and paste its output into Render.
- `CLIENT_ORIGIN` with the final Vercel production origin, such as `https://your-orbit.vercel.app`. Set it after step 3 and redeploy. Use the exact origin without a trailing slash.

Render supplies `PORT`. If the first deploy waits on MongoDB access, add the Render outbound ranges in Atlas and retry. Then open your Render URL at `/api/v1/health` and look for `{"data":{"status":"ok"}}`.

Optional server-only variables enable the provider-backed features.

- `CLOUDINARY_URL` with the authenticated Cloudinary connection URL for attachments.
- `GEMINI_API_KEY` and `GEMINI_MODEL` with your API key and a model available to that key that supports structured output.
- `SMTP_URL` and `MAIL_FROM` for password reset and email invites. `MAIL_FROM` must be a verified sender. Render Free blocks outbound SMTP on ports 25, 465, and 587. Use a plan and provider endpoint that allow your SMTP port if you need these email flows.

[Render monorepo settings](https://render.com/docs/monorepo-support) · [Node version settings](https://render.com/docs/node-version) · [Render SMTP restrictions](https://render.com/articles/can-i-send-email-over-smtp-from-render)

## 3. Vercel client

Import the GitHub repository into Vercel.

- **Framework Preset** Vite
- **Root Directory** `client`
- **Include source files outside of the Root Directory** On, for the shared npm workspace files and lockfile.
- **Node.js Version** 22.x
- **Install Command** `cd .. && npm ci --include=dev`
- **Build Command** `npm run build`
- **Output Directory** `dist`
- **Production environment variable** `VITE_SOCKET_URL` with the HTTPS Render service origin, such as `https://your-orbit-api.onrender.com`, without a trailing slash.

Deploy, copy the primary production origin, then set that value as `CLIENT_ORIGIN` in Render and redeploy the API. The frontend uses a same-origin Vercel rewrite for REST and connects directly to Render for Socket.io. Keep the Atlas URI and all secrets in Render.

[Vercel monorepo settings](https://vercel.com/docs/monorepos/monorepo-faq) · [Vercel rewrites](https://vercel.com/docs/routing/rewrites)

## 4. Test the live links

1. Open Render's `/api/v1/health` and `/api/v1/docs/`. Open the Vercel home page and `/demo`. Reload `/demo` directly to verify the SPA rewrite.
2. Register a test account through Vercel. Create a workspace, project, and task. Refresh the project URL, verify that you remain signed in, and confirm the task persisted.
3. Create a Member invite link in workspace settings. Open it in a private window, create a second account, accept the invite, and open the same project. Move a card between columns in one session and verify the other updates immediately. Check the online count, cursor, and task order after reload.
4. Mention the second account in a comment using `@` followed by its full name. Verify that the comment and history appear, and check the recipient's Notifications screen. Change the account's role to Viewer, reload its board, and verify that task write controls are hidden.
5. Open Analytics and confirm the status counts match the board. If configured, verify a small attachment upload and download, Gemini subtask suggestions and a board summary, and email invite and password-reset delivery.
6. Sign out and reload a protected route. It should return you to sign-in.
