# Android King Time Attack

Live scoreboard for Android King's Time Attack simulator events. Each event
has its own details, poster, prizes and standings; the public sees the one
marked current. Players follow the standings on their phones, the event TV
shows both categories with a QR code, and staff add times from Race Control.
Players added with a phone number get the scoreboard link on WhatsApp, and
anyone in P1 to P3 gets a message when their position changes.

## Pages

| Address           | Who        | What                                                         |
| ----------------- | ---------- | ------------------------------------------------------------ |
| `/`               | Everyone   | Live scoreboard, made for phones. Search for your name.      |
| `/display`        | Event TV   | Both categories side by side, QR code, fullscreen button.    |
| `/admin`          | Staff      | Add racers and times, edit, delete. Password protected.      |
| `/admin/data`     | Staff      | Every entry with phone numbers, filter and sort by event, export to Excel. |
| `/admin/events`   | Staff      | Create events, set dates, venue, poster and prizes, choose the current one. |
| `/admin/messages` | Staff      | Every WhatsApp message sent or failed.                       |

## How it fits together

```
Browser ──> Node server (server/) ──> Supabase (service role key)
                 │
                 └──> WhatsApp (Meta Cloud API or WAHA)
```

Browsers never talk to Supabase. The server keeps the Supabase key, sends
the public only names and times, and shows phone numbers only to staff who
logged in at `/admin`. The tables have row level security on and no
policies, so the public Supabase key can read nothing.

Live updates reach browsers over Server-Sent Events (`/api/stream`). The
server also re-reads the table every 20 seconds, so edits made directly in the
Supabase dashboard show up too.

## Set up Supabase

1. Open your Supabase project, go to **SQL Editor**, paste the whole of
   [supabase/schema.sql](supabase/schema.sql) and run it. It creates
   `akta_events`, `akta_leaderboard` and `akta_notifications`. It is safe to run
   again. Entries made before events existed are put into a first event, which
   you can rename in Race Control -> Events.
2. Go to **Project Settings -> API** and copy the **Project URL** and the
   **service_role** key. The service_role key can read and change everything
   in the project: keep it on the server only, never in git or in the browser.

## Run it on your computer

```bash
cp .env.example .env      # then fill in the values
npm install
npm run dev               # http://localhost:3000
```

`npm run dev` runs the server with live reloading for both the pages and the
server code. With `WHATSAPP_PROVIDER=log`, messages are printed in the
terminal instead of being sent.

## Deploy on Coolify

The repository includes a [docker-compose.yaml](docker-compose.yaml) made for
Coolify: it lists every setting, so Coolify creates the environment variables
for you instead of you typing them in.

1. Push this repository to GitHub (or GitLab, or any git host Coolify can reach).
2. In Coolify: **Project -> + New -> Resource**, pick the repository and the
   `main` branch.
3. **Build Pack: Docker Compose**. Base Directory `/`, Docker Compose Location
   `/docker-compose.yaml`.
4. **Domains**: for the `app` service, add your address with the port,
   e.g. `https://timeattack.example.com:3000` (the `:3000` tells Coolify which
   container port to send traffic to; visitors still use the normal address).
   Point that domain's DNS A record at your Coolify server. Coolify gets the
   HTTPS certificate.
5. **Environment Variables**: they are already listed. Fill in the three
   required ones; Coolify won't deploy until they have values.

   | Variable                    | What to do                                         |
   | --------------------------- | -------------------------------------------------- |
   | `SUPABASE_URL`              | Required. Supabase Project URL                     |
   | `SUPABASE_SERVICE_ROLE_KEY` | Required. Supabase service_role / secret key       |
   | `ADMIN_PASSWORD`            | Required. Password for `/admin`                    |
   | `SESSION_SECRET`            | Nothing: Coolify generates it                      |
   | `PUBLIC_SITE_URL`           | Nothing: taken from the domain in step 4           |
   | `WHATSAPP_PROVIDER`         | `log` by default; `meta` or `waha` when ready      |
   | `R2_*`                      | Optional, for poster uploads (see below)           |

6. **Deploy**.

Coolify watches the health check in the compose file: every 30 seconds it
calls `/api/health` inside the container. The check passes as long as the
server is running. It also reports whether Supabase is answering, which you
can open in a browser at `https://your-domain/api/health`:

```json
{ "ok": true, "database": { "ok": true, "lastSyncAt": "...", "secondsSinceSync": 5 } }
```

A Supabase outage shows as `"database": { "ok": false }` but does not fail the
health check, so the site stays up and keeps showing the last standings
instead of being taken offline.

You can also deploy with **Build Pack: Dockerfile** (port 3000); then enter
the variables from [.env.example](.env.example) by hand, including
`SESSION_SECRET` (`openssl rand -hex 32`) and `PUBLIC_SITE_URL`.

## Event posters on Cloudflare R2

Optional. Without R2, paste a poster link when editing an event.

1. Cloudflare dashboard -> **R2** -> create a bucket, e.g. `aktimeattack`.
2. In the bucket's **Settings**, turn on public access: either the `r2.dev`
   subdomain or (better for a live event) a custom domain such as
   `posters.example.com`. That address is `R2_PUBLIC_URL`.
3. **R2 -> Manage API tokens -> Create API token** with **Object Read & Write**
   on that bucket. Copy the Access Key ID and Secret Access Key.
4. Set `R2_ACCOUNT_ID` (shown on the R2 overview page), `R2_ACCESS_KEY_ID`,
   `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` and `R2_PUBLIC_URL`.

Posters are uploaded through the app's server, so the R2 keys never reach the
browser.

Run one copy of the app only. Position alerts are worked out inside the
server, and two copies would each send them.

## WhatsApp

Choose a provider with `WHATSAPP_PROVIDER`. The Messages tab in Race Control
shows what was sent and any errors.

Staff pick the country code in front of the phone number (Malaysia +60 by
default) and a leading 0 is dropped, so numbers are saved as
`+60123456789`, ready for WhatsApp. Numbers without a country code (for
example ones edited directly in Supabase) are read as
`WHATSAPP_DEFAULT_COUNTRY` (MY).

### `log`: test mode

Nothing is sent; messages appear in the server log. Race Control shows a
banner while this is on.

### `meta`: WhatsApp Cloud API (official)

Free to start, but Meta only lets a business message someone first with an
approved **template**.

1. Create an app at developers.facebook.com, add **WhatsApp**, and add a
   phone number for the business.
2. In WhatsApp Manager, create two **Utility** templates. Their variables must
   be in this order:

   **Scoreboard link** (e.g. name `time_attack_link`)
   > Hi {{1}}, thanks for racing in the Android King Time Attack at {{2}} ({{3}} category).
   > Your result: {{4}}. Follow the live scoreboard: {{5}}

   **Position alert** (e.g. name `time_attack_position`)
   > Position update for {{1}} ({{2}} category): you were {{3}}, you are now {{4}}.
   > See the live scoreboard: {{5}}

3. Set `WHATSAPP_META_TOKEN` (a permanent system user token),
   `WHATSAPP_META_PHONE_NUMBER_ID`, `WHATSAPP_META_TEMPLATE_WELCOME`,
   `WHATSAPP_META_TEMPLATE_RANK_CHANGE` and `WHATSAPP_META_TEMPLATE_LANGUAGE`
   (the language code the templates were approved in, e.g. `en` or `en_US`).

### `waha`: self-hosted gateway

[WAHA](https://waha.devlike.pro) links an ordinary WhatsApp number by
scanning a QR code, the same way WhatsApp Web works. There are no templates
or business checks, and it can run on the same Coolify server. It is not an
official WhatsApp API, so WhatsApp may block a number that sends a lot.
Use a separate number for the event, not anyone's personal one.

1. In Coolify, add a resource from the Docker image `devlikeapro/waha` and give
   it an API key (a random string) as WAHA's documentation describes for your
   version.
2. Open its dashboard, start the `default` session and scan the QR code with
   the event phone (WhatsApp -> Linked devices).
3. In this app set `WAHA_URL` (the WAHA resource's address), `WAHA_API_KEY`
   (the same random string) and `WAHA_SESSION=default`.

### When messages go out

- **Scoreboard link**: once per racer, as soon as they are saved with a
  phone number. Changing the number sends it again to the new number. Staff
  can resend it from Race Control if it failed.
- **Position alert**: to anyone who was P1, P2 or P3 when their position
  changes (overtaken, pushed off the podium, or moving up). The server waits
  `RANK_ALERT_DELAY_SECONDS` (30 by default) after the last change, so a typo
  fixed straight away messages no one.

## Scripts

| Command         | What it does                                     |
| --------------- | ------------------------------------------------ |
| `npm run dev`   | Development server with live reloading           |
| `npm run build` | Build the pages into `dist/`                     |
| `npm start`     | Production server (needs `npm run build` first)  |
| `npm run lint`  | Check the code with ESLint                       |
