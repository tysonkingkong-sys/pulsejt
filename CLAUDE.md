# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

PULSE is a Node.js/Express payment server for selling After Effects plugins. It handles Stripe payment integration, customer license management, and secure file downloads.

## Commands

```bash
npm install          # Install dependencies
npm start            # Start production server (node server.js)
npm run dev          # Start with auto-reload (nodemon server.js)
npm run stripe:listen # Forward Stripe webhooks to localhost for testing
```

## Architecture

### Server (`server.js`)
Single Express server handling:
- **Stripe webhook** (`POST /webhook/stripe`) - Receives `checkout.session.completed` events, creates customer records with license keys
- **Discord OAuth** (`GET /auth/discord`, `/auth/discord/callback`) - Primary login method via Discord
- **Auth APIs** - `/api/verify-email`, `/api/verify-license`, `/api/verify-token` for customer authentication
- **Download APIs** - `/api/downloads` lists available files, `/api/download/:fileId` serves protected files

### Customer Database (`CustomerDatabase` class)
JSON-file-based storage in `data/customers.json`:
- `customers` - Keyed by normalized email, stores license, Stripe IDs, purchase info, Discord info
- `licenses` - Maps license keys to emails for lookup
- `discordUsers` - Maps Discord IDs to customer emails
- `downloads` - Audit log of all file downloads

Access tokens are time-limited (7 days) and stored per-customer. Each customer can have up to 5 active tokens. Discord users without purchases can still log in but won't see downloads.

### Frontend
Static files served from `public/`:
- `index.html` - Homepage
- `download.html` - Purchase page with Stripe payment links
- `my-downloads.html` - Customer portal (verifies via session ID, email, or license)

### Protected Downloads
Files in `downloads/` directory are served only after token verification. File IDs map to actual filenames in `server.js:502-506`.

## Environment Variables

Required for payments:
- `STRIPE_SECRET_KEY` - Stripe API secret key
- `STRIPE_WEBHOOK_SECRET` - Webhook signing secret

Required for Discord login:
- `DISCORD_CLIENT_ID` - Discord application client ID
- `DISCORD_CLIENT_SECRET` - Discord application client secret
- `DISCORD_REDIRECT_URI` - OAuth callback URL (e.g., `https://yoursite.com/auth/discord/callback`)

Optional:
- `PORT` (default: 3000)
- `SITE_URL` - For redirects
- `JWT_SECRET` - Auto-generated if not set
- `ADMIN_KEY` - For `/api/admin/customers` endpoint
- `DOWNLOADS_DIR`, `DATABASE_FILE` - Custom paths

## Key Flows

1. **Purchase**: Customer pays via Stripe → webhook creates customer record with license → customer redirected to `/my-downloads.html?session={SESSION_ID}`

2. **Discord Login**: User clicks "Continue with Discord" → redirects to Discord OAuth → callback exchanges code for token → fetches Discord user info → creates/links account → redirects to `/my-downloads.html?discord_token={TOKEN}`

3. **Return Access**: Customer enters email or license → server creates access token → token used for download requests
