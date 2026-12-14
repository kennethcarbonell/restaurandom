# Restaurandom

Save the food spots you like, then let Restaurandom pick where to eat.

- **Pick for me**: a random spot from your own list, filtered by category, price, favorites, or "not somewhere we went this week". Rerolls don't repeat until every match has come up.
- **Your spots**: name, categories, price, area, address, link, notes, favorite, and a visit log ("We're going!" / "We went here today").
- **Categories**: built-in cuisines, food types and dining styles (sit-down, takeout, delivery, drive-thru...), plus your own, each in a group (Cuisine, Type, Dining or Other) with an emoji. Drag any category, built-in ones too, to another group on the Categories screen.
- **Search**: instant search over your saved spots, plus optional online restaurant search (Geoapify) on the Add screen that fills in the form for you.
- Built for phones first (add it to your home screen), works on desktop. Light, Dark, or match your device (the small button at the top right).
- **Accounts**: each person signs in with their own username and password and has their own list. The admin invites people with one-time links (menu at the top right → *Account & people*). Data is one SQLite file.

## Run it on Proxmox

Restaurandom is one small Docker container (about 350 MB image, ~50 MB RAM). The easiest home for it is a Debian LXC container.

1. **Create the container** in the Proxmox UI: *Create CT* → template **Debian 12** (or Ubuntu 24.04), 1 CPU, 512 MB RAM, 4 GB disk is plenty.
   Under *Options → Features*, turn on **nesting** (Docker needs it; also `keyctl` if the container is unprivileged).
2. **Start it**, open its console, and run as root:

   ```sh
   apt-get update && apt-get install -y curl
   bash -c "$(curl -fsSL https://raw.githubusercontent.com/kennethcarbonell/restaurandom/main/deploy/proxmox/install.sh)"
   ```

   The script installs Docker, puts the app in `/opt/restaurandom`, asks for your Geoapify key and an optional password, and starts it. It prints the address, e.g. `http://192.168.1.50:8080`.
3. On your phone, open that address and use **Add to Home Screen**.

**Update** later with `/opt/restaurandom/deploy/update.sh` (or by running the install script again). It backs up your data, pulls the new version, restarts, and removes the old image. Your data and settings are kept.

**Backups**: `deploy/backup.sh` saves the database and session secret to `/opt/restaurandom/backups/restaurandom-<date>.tgz` and keeps only the newest 3 (set `BACKUP_KEEP` for more or fewer), so backups never pile up. Updates run it automatically. Proxmox's normal container backup (vzdump) captures everything too. Restore steps are at the top of the script.

**Reaching it away from home**: keep it on your LAN and use a VPN like Tailscale or WireGuard, or put it behind a reverse proxy (Nginx Proxy Manager, Caddy, Cloudflare Tunnel) after setting up accounts.

A VM instead of an LXC works the same way: install Docker, then follow from step 2.

## Accounts

A new install works without signing in. Open the menu at the top right → **Account & people** → **Set up accounts** and pick a username and password: everything already saved stays on your account, and you become the admin. From then on everyone signs in with their own account, and `APP_PASSWORD` no longer applies.

To add someone, tap **Create invite link** and send it to them. Each link works once, for 7 days, and they get their own empty list. The admin can cancel unused links and remove people (with their spots). Changing your password signs out your other devices.

## Settings

Copy `.env.example` to `.env` next to `compose.yaml`. All settings are optional.

| Setting | What it does |
| --- | --- |
| `HOST_PORT` | Port the app is reachable on. Default `8080`. |
| `APP_PASSWORD` | Shared password, only used until accounts are set up. Empty = no password. |
| `SEARCH_PROVIDER` | Online search: `geoapify` (default), `photon`, or `none`. |
| `GEOAPIFY_API_KEY` | Free key from [myprojects.geoapify.com](https://myprojects.geoapify.com) (3,000 searches/day). Without it, online search is hidden and everything else works. |
| `PHOTON_URL` | Your own [Photon](https://github.com/komoot/photon) server, when `SEARCH_PROVIDER=photon`. |
| `SEARCH_BIAS` | Center of online search as `lat,lon`. Default San Jose (`37.3382,-121.8863`). |
| `SEARCH_RADIUS_MILES` | Only show places within this many miles of the center, nearest first. Default `50`; `0` = no limit. |
| `SEARCH_BIAS_LABEL` | Name shown for the default center. Default `San Jose, CA`. |

Each person can also set their own search location (city, ZIP, address, or current location over https) and radius on the **Search a spot** tab; the settings above are the defaults.

The Geoapify key stays on the server; the browser only talks to Restaurandom. Searches are cached for a day to save credits. Results show "Powered by Geoapify · © OpenStreetMap contributors" as Geoapify's free plan requires.

## Developing

Needs Node 24+.

```sh
npm install
npm run dev        # API on :8080 + web app with hot reload on http://localhost:5173
npm test           # API tests
npm run typecheck
```

Build and run the container locally: `docker compose up -d --build`.

### How it's put together

```
server/            Node + Hono API, runs TypeScript directly (no build step)
  index.ts         entry: config from env, serves the API and the built web app
  app.ts           routes + input validation (zod)
  store.ts         all database queries; every row is scoped by user
  db.ts            SQLite (Node's built-in node:sqlite) + migrations
  search/          online place search providers (Geoapify, Photon) behind one interface
web/               React + Vite single-page app (mobile-first)
deploy/proxmox/    install script for a Proxmox LXC/VM
```

- **Accounts**: there is one user today, but every spot and custom category already belongs to a user, so adding real accounts and sharing later won't need a data migration.
- **Adding a search provider**: implement `PlaceSearchProvider` in `server/search/`, register it in `server/search/index.ts`.
- **Schema changes**: append a new entry to `MIGRATIONS` in `server/db.ts`; it runs once on startup.
- **CI**: pull requests run typecheck, tests and a build. Pushes to `main` publish `ghcr.io/kennethcarbonell/restaurandom:latest` (amd64 + arm64), which is what `docker compose pull` fetches.
