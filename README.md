<div align="center">

<img src="./docs/relay-hero-animated.svg" alt="Relay — Real-Time Direct Messaging Animated Banner" width="100%" />

<br />

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0095F6?style=for-the-badge&logo=githubpages&logoColor=white)](https://rexroshan002.github.io/real-time-chat-application/)
[![Sponsor Relay](https://img.shields.io/badge/Sponsor%20%E2%9D%A4-Support%20via%20UPI-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white)](#-support--sponsor)
[![Powered by Supabase](https://img.shields.io/badge/Supabase-Auth%20%7C%20Realtime%20%7C%20Storage-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)
[![Privacy Policy](https://img.shields.io/badge/Privacy%20Policy-Public-18181B?style=for-the-badge&logo=shield&logoColor=white)](https://rexroshan002.github.io/real-time-chat-application/privacy.html)

**Direct messages, live presence, any-format file sharing, and collaborative Buy Lists — crafted without feed clutter.**

</div>

---

## Live Demo Walkthrough

<div align="center">
  <img src="./docs/relay-demo.gif" alt="Relay Animated Product Walkthrough — Thinking Orbs Boot, Live DM & File Sharing, Interactive Buy Lists" width="840" />
  <p><sub><b>Thinking Orbs Boot Loader</b> &rarr; <b>Live DM, Presence, Reactions &amp; 5 MB Cloud File Sharing</b> &rarr; <b>Animated Interactive Buy Lists</b></sub></p>
</div>

---

## Why Relay?

Most chat demos look great until you open a second browser window, drop a file on GitHub Pages, lose Wi-Fi mid-message, or hit a missing route. **Relay** is engineered as a complete, production-ready Instagram-DM-inspired messaging web app backed by **Supabase** (Auth + Google OAuth PKCE, PostgreSQL with Row-Level Security, Realtime Presence, Broadcast Typing, and public Storage).

### Core Highlights

- **Instagram-DM Focused Experience**: Clean 1:1 direct threads, group conversations, `@username` handles, 24-hour status notes, quick heart, inline replies, emoji reactions, read receipts (`Seen`), and message unsend — zero algorithmic feed, zero camera bloat.
- **Supabase Realtime Presence & Typing**: Instant **Online / Offline** indicators via Supabase Presence (`sync`, `join`, `leave`) and live Broadcast typing indicators.
- **Any-Format File Sharing (5 MB Cap)**: Uploads directly to Supabase Storage (`chat-attachments` public bucket) with permanent HTTPS URLs, image previews, safe cross-origin downloads (`?download=`), and smart filename encoding.
- **Interactive Buy Lists (Shopping Checklists)**: Animated SVG progress ring, tactile checkmark-draw and strikethrough micro-interactions, live **Add / Share People** directly into Relay chats, one-tap **WhatsApp** share, and **`.png` card / `.txt`** export.
- **Thinking Orbs Loading Screen**: Smooth compositor-only (`transform`/`opacity`) orbital loading animation on app boot and thread switches.
- **Resilient Error Handling**: Dedicated branded `404.html` error page, React `ErrorBoundary` with recovery controls, live **Offline / Reconnecting** banner with auto-sync, and human-readable error normalization.
- **Light, Dark & System Themes**: Monochrome + signal-blue (`#0095F6`) palette engineered for day and night legibility.

---

## Tech Stack & Architecture

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS v4, Lucide Icons | Fast SPA with responsive desktop & mobile inbox-to-thread transitions |
| **Authentication** | Supabase Auth (Email/Password + Google OAuth PKCE) | Secure sessions, `@username` login lookup, and GitHub Pages-compatible OAuth callback |
| **Database** | Supabase PostgreSQL + Row-Level Security (RLS) | `profiles`, `conversations`, `conversation_participants`, `messages`, `message_reactions` |
| **Realtime** | Supabase Realtime (`postgres_changes`, `presence`, `broadcast`) | Live message delivery, online/offline status dots, typing indicators, instant reactions |
| **File Storage** | Supabase Storage (`chat-attachments` public bucket) | Direct browser upload up to 5 MB per file with permanent public HTTPS URLs |
| **Deployment** | GitHub Pages (`/real-time-chat-application/`) + Express dev/API server | Static production bundle with `404.html` and `privacy.html` |

---

## Instagram DM Reference: Basic Scenarios, Problems & Solutions

Whether you are using Relay every day or building your own Instagram-DM-style messaging app, here is a complete practical reference covering every core DM scenario, common failure mode, and exact solution.

| # | Scenario | Common Problem | Relay Solution & Best Practice |
| :-: | :--- | :--- | :--- |
| **1** | **Account Sign-In & Google OAuth** | Google sign-in opens a blank page, loops, or fails with `redirect_uri_mismatch` on GitHub Pages. | Relay uses Supabase PKCE flow with a dedicated static `/auth/callback/index.html` and clean redirect URL. Ensure your deployed origin (`https://<user>.github.io/real-time-chat-application/`) is added under **Supabase &rarr; Auth &rarr; URL Configuration**. |
| **2** | **Claiming a `@username` Handle** | Duplicate handles, uppercase/spaces breaking mentions, or `is_username_available` RPC missing. | Handles are normalized to lowercase (`[a-z0-9._]`, 3–24 chars) and checked in real time. Run `supabase/schema.sql` once so the `is_username_available` and `resolve_email_for_username` RPC functions exist. |
| **3** | **Live Online / Offline Presence** | Users appear "Online" forever after closing a tab, or presence flickers between tabs. | Supabase Realtime Presence tracks `sync`, `join`, and `leave` events, calls `untrack()` on sign-out/unload, and falls back to `last_seen_at` timestamps when offline. |
| **4** | **Starting a New Direct Message** | Users cannot find newly registered people or accidentally create duplicate 1:1 threads with the same person. | Use the searchable **People** tab or **New Message** compose modal. Relay queries `profiles` directly and automatically reuses an existing 1:1 thread instead of creating duplicates. |
| **5** | **Sending Images & Any-Format Files** | File shows raw text, fails with `"File wasn't available on site"`, or breaks on static hosting like GitHub Pages. | Never rely on ephemeral local `/api/uploads/` paths in production. Relay uploads directly to Supabase Storage (`chat-attachments` public bucket), stores permanent HTTPS URLs, and appends `?download=<filename>` for reliable downloads. |
| **6** | **Large File Upload Limits** | Uploading a huge video stalls the browser or drains free storage quota quickly. | Relay enforces a clean **5 MB** per-file limit before upload starts and surfaces a clear inline error instead of silently failing. |
| **7** | **Read Receipts (`Seen`) & Unread Badges** | Unread badge stays stuck after opening a chat, or `Seen` never updates for the sender. | Opening a thread or receiving a new message while active updates `conversation_participants.last_read_at`. Comparing the recipient's `last_read_at` against the latest message timestamp drives `Seen`. |
| **8** | **Live Typing Indicators** | Typing dots stay stuck on screen if the other user closes the app mid-sentence. | Relay broadcasts lightweight ephemeral `typing` events over Supabase Realtime Broadcast with automatic timeout decay (auto-clears after ~2.5 s of inactivity or immediately on send). |
| **9** | **Inline Replies, Reactions & Double-Tap Heart** | Replying to an old message loses context, or tapping the same emoji creates duplicate reaction rows. | Messages store `reply_to_id` to render a crisp quoted preview above the bubble. `message_reactions` enforces a unique `(message_id, user_id)` constraint so tapping the same emoji toggles it off cleanly. |
| **10** | **Unsending a Message** | Hard-deleting a row breaks reply threads referencing that message. | Relay uses soft-delete (`deleted_at = now()`, clearing body) so reply references degrade gracefully to `"Message unsent"` without crashing the timeline. |
| **11** | **Group Conversations** | Hard to tell who sent which bubble in a group, or how to manage participants. | Group threads automatically show sender names above incoming message clusters, display member lists in the Details drawer, and allow muting/pinning per participant. |
| **12** | **Network Drop / Offline Mid-Message** | Hitting Send while Wi-Fi drops wipes the typed draft and leaves a cryptic `TypeError: Failed to fetch`. | Relay displays a live **Offline / Reconnecting** banner, **preserves your unsent draft** in the composer on failure, shows a friendly plain-language error, and automatically re-syncs threads the moment connectivity returns. |
| **13** | **Long Thread Navigation & Copying Text** | Scrolling up to read older messages makes it tedious to jump back to new ones or copy a link/code. | Hovering or focusing any message reveals a 1-click **Copy** button; scrolling up reveals a floating **Jump to latest** button with smooth scrolling. |
| **14** | **Sharing Checklists / Buy Lists Across Apps** | Friends on WhatsApp don't have the app open, or group shopping lists turn into messy chat walls. | Relay's **Buy Lists** panel lets you check off items with animated progress, share interactive list cards directly into Relay threads, send formatted lists to **WhatsApp**, or export a clean `.png` / `.txt`. |
| **15** | **Broken URLs, Deep Links & Runtime Crashes** | Visiting a mistyped GitHub Pages path shows a generic GitHub 404, or a JS error renders a blank white screen. | Relay ships a branded `Frontend/public/404.html` page and wraps the entire React tree in `<ErrorBoundary>` with **Try again**, **Reload**, and **Reset session** recovery actions. |

> **In-App Quick Reference**: Click the **`?`** (Help & DM Guide) button in the bottom-left sidebar footer at any time to search these scenarios right inside Relay.

---

## Supabase Free Plan Capacity Reference

Planning to run Relay on a free Supabase project? Here is what the Supabase Free tier includes:

| Resource | Supabase Free Quota | Practical Relay Estimate |
| :--- | :--- | :--- |
| **Database Size** | `500 MB` PostgreSQL | ~500,000+ text messages & profiles |
| **File Storage** | `1 GB` (`chat-attachments`) | ~200 files at the 5 MB cap (or ~2,000 typical compressed photos) |
| **Cached / Uncached Egress** | `5 GB` / month | Ideal for friend groups, teams & portfolios |
| **Monthly Active Users (MAU)** | `50,000` MAU | Email + Google OAuth included |
| **Realtime Concurrent Connections** | `200` concurrent | Live presence + typing + messages |

---

## Quick Start & Setup

### 1. Clone & Install

```bash
git clone https://github.com/rexroshan002/real-time-chat-application.git
cd real-time-chat-application
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (and `Frontend/.env` if building the frontend directly):

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### 3. Set Up Supabase Schema & Storage Bucket

1. Open your **Supabase Dashboard &rarr; SQL Editor** and execute `supabase/schema.sql`.
2. Open **Storage &rarr; Buckets**, create a **public** bucket named **`chat-attachments`**, and run these Storage RLS policies:

```sql
-- Allow signed-in users to upload files to chat-attachments
create policy "Authenticated users can upload chat attachments"
on storage.objects for insert
to authenticated
with check (bucket_id = 'chat-attachments');

-- Allow anyone to view/download public chat attachments
create policy "Public can view chat attachments"
on storage.objects for select
to public
using (bucket_id = 'chat-attachments');

-- Allow signed-in users to update/replace their uploaded attachments
create policy "Authenticated users can update chat attachments"
on storage.objects for update
to authenticated
using (bucket_id = 'chat-attachments');
```

3. For **Google OAuth**, enable Google in **Supabase &rarr; Authentication &rarr; Providers** and add your site URL and `/auth/callback` redirect URL under **Authentication &rarr; URL Configuration**.

### 4. Run Locally & Deploy to GitHub Pages

```bash
# Development server (http://localhost:3000)
npm run dev

# Production build (outputs to Frontend/dist)
npm run build
```

Push to `main` with GitHub Pages configured to deploy via GitHub Actions (`.github/workflows/deploy-pages.yml`). Static pages deploy cleanly to:
- App: `/real-time-chat-application/`
- Privacy Policy: `/real-time-chat-application/privacy.html`
- Branded 404 Page: `/real-time-chat-application/404.html`

---

## Support & Sponsor

If **Relay** saved you time, inspired your build, or you simply enjoy using it, you can support ongoing development and hosting directly via UPI!

<div align="center">

[![Sponsor Rex Roshan](https://img.shields.io/badge/Sponsor%20Relay-%E2%9D%A4%20UPI%20Support-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://rexroshan002.github.io/real-time-chat-application/#sponsor)

<br /><br />

<img src="./docs/upi-sponsor-qr.png" alt="Scan to Support Rex Roshan via UPI (rexroshan005-3@okicici)" width="260" />

<br />

**Rex Roshan** &bull; UPI ID: `rexroshan005-3@okicici`  
<sub>Scan with Google Pay, PhonePe, Paytm, BHIM, or any UPI app — or click the heart icon inside Relay to copy the UPI ID in one tap.</sub>

</div>

---

## Privacy & Contact

- **Privacy Policy**: [View Privacy Policy](https://rexroshan002.github.io/real-time-chat-application/privacy.html)
- **Maintainer**: Rex Roshan — [roshanrdrheal@gmail.com](mailto:roshanrdrheal@gmail.com)
