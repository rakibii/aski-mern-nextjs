# Free hosting: Vercel + Render + MongoDB Atlas

For testing before launch. Free plans have limits:

- **Vercel Hobby** is for non-commercial use only. Upgrade (or move) before taking real payments.
- **Render Free** sleeps after 15 minutes without traffic; the next visit waits about a minute. Its disk is wiped on restart, so files uploaded to the server can disappear (set the `AWS_*` settings to keep uploads in S3).
- **Atlas M0** gives a small free database (512 MB).

| Part | Where | Example address |
|---|---|---|
| Backend (API + chat) | Render, from `render.yaml` | `https://aski-api.onrender.com` |
| Website | Vercel, root directory `frontend` | `https://aski-web.vercel.app` |
| Admin panel | Vercel, root directory `admin` | `https://aski-console.vercel.app` |
| Database | MongoDB Atlas M0 | — |

Use the real addresses each service gives you in place of the examples.

## 1. Database (MongoDB Atlas)

1. Create a free **M0** cluster (region: Singapore, close to the Render backend).
2. Database Access: add a database user with a strong password.
3. Network Access: allow `0.0.0.0/0` (Render's free plan has no fixed address).
4. Copy the connection string and add a database name, e.g. `.../aski?retryWrites=true&w=majority`.

## 2. Backend (Render)

1. New → Blueprint → pick this repository. Render reads `render.yaml`.
2. Fill in the values it asks for:
   - `DATABASE_URL`: the Atlas connection string.
   - `FRONTEND_HOST`: the website address. `FRONTEND_HOSTS`: the admin panel address.
   - `BACKEND_PUBLIC_URL`: this service's own address.
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: required (the backend won't start without them).
   - `EMAIL_*`: an SMTP account, needed for email sign-up codes. Without it, use Google sign-in.
3. After it deploys, open `<backend>/health` to check it's running.

## 3. Website and admin panel (Vercel)

Create two projects from this repository: Root Directory `frontend`, then `admin`.

Website environment variables:

| Name | Value |
|---|---|
| `API_URL` | backend address |
| `NEXT_PUBLIC_API_URL` | the website's own address |
| `NEXT_PUBLIC_SOCKET_URL` | backend address |
| `JWT_ACCESS_TOKEN_SECRET_KEY`, `JWT_REFRESH_TOKEN_SECRET_KEY` | the same values Render generated |
| `ADMIN_ENTRY_PATH` | your secret admin shortcut, e.g. `/aski-staff-xxxxxx` |
| `ADMIN_APP_URL` | admin panel address |

Admin panel: the same, except `NEXT_PUBLIC_API_URL` is the admin panel's own address and there is no `ADMIN_*`.

The site sends `/api`, `/auth` and `/uploads` through its own address to the backend, so the login cookie stays on the site's address. Live chat connects to the backend directly with a short-lived pass from `/api/user/socket-token`.

## 4. Google sign-in

In Google Cloud Console → Credentials → your OAuth client, add:

- Authorized JavaScript origin: the website address.
- Authorized redirect URI: `<website address>/auth/google/callback`.

## 5. First admin account

Never run `npm run seed` or `seed-admin.mjs` on this database: they add demo accounts with a known password. Instead, from `backend/` on your computer:

```
DATABASE_URL="<Atlas connection string>" npm run create-admin -- you@example.com
```

The password is typed in the terminal and never shown.
