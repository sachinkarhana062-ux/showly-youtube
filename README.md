# Showly for YouTube

A personal YouTube memory log, thought-evolution vault, and social wrapper inspired by Showly—built with **Next.js (App Router, TypeScript, Tailwind CSS)**, **Firebase (Google Auth + Cloud Firestore)**, an **Android APK wrapper**, and a **Chrome Auto-Sync Extension**.

- **Live Web App / PWA:** https://showly-youtube.vercel.app
- **Download Android APK:** Check [GitHub Releases](https://github.com/sachinkarhana062-ux/showly-youtube/releases) for `showly-youtube.apk`

---

## Features

1. **Core Player & Automatic Watch Log (`/`)**
   - Paste any YouTube URL/ID or share directly from the Android YouTube app (`share_target`).
   - Official 16:9 YouTube IFrame Player with oEmbed caching and graceful `101`/`150` embed-blocked fallback.
   - Auto-logs a watch entry after 30 seconds of active playback (`watch_logs`), with full chronological watch timestamps.
   - Personal `0–10` ratings (`ratingHistory`) and timestamped reflections (`Only Me` vs `Followers Only`, capturing `ratingSnapshot`).
   - **YouTube Library Sync:** Connect read-only Google OAuth (`youtube.readonly`) to browse **Subscriptions**, **Liked Videos**, and **Playlists** inside Showly without pasting URLs.

2. **Social Layer (`/feed` & `/profile`)**
   - Unique `@username` profiles, follow requests/acceptance, and per-user privacy (`All Followers`, `Selected Only`, `Private`) with privacy remark badges.
   - Friends' Activity Feed showing followed friends' ratings, follower-only notes, and shared watch history.

3. **Subreddit-Style Categories & Accuracy Voting (`/explore` & `/c/[slug]`)**
   - Curated and custom `c/<slug>` categories with `Personal`, `Followers`, and `Community` scopes.
   - Transactional `+1` / `-1` accuracy voting with anti-shaming `-3` low-confidence auto-collapse.

4. **Personal Memory Vault (`/vault`)**
   - Client-side `Fuse.js` fuzzy search across video titles, old notes (with highlighted snippets), and category recall cues.
   - Dual-range `0–10` rating filters, category filters, `"Thoughts Evolved (2+ notes)"`, **Then vs. Now** comparison, **Full Timeline**, **JSON / Markdown export**, and **Google Takeout History Importer** (`watch-history.json` / `watch-history.html`).

5. **Desktop Chrome Auto-Sync Extension (`extension/`)**
   - Manifest V3 extension that passively logs `youtube.com` watches (`30s+`) directly to your Showly Firestore Vault.

---

## Quick Setup

### Web App (Local / Self-Host)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.local.example` to `.env.local` and populate your Firebase Web App keys (`NEXT_PUBLIC_FIREBASE_*`).
3. Enable **Google Sign-In** (Authentication), **Cloud Firestore**, and optionally **YouTube Data API v3** in Google Cloud Console for OAuth library sync.
4. Deploy `firestore.rules` and `firestore.indexes.json` to your Firebase project, then start:
   ```bash
   npm run dev
   ```

### Android APK
- Download `showly-youtube.apk` from [Releases](https://github.com/sachinkarhana062-ux/showly-youtube/releases), or build locally with Android SDK + Gradle inside `android/`:
  ```bash
  cd android
  gradle assembleRelease
  ```

### Desktop Chrome Extension (`extension/`)
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder.
3. Open Showly (`/profile`) while signed in and click **Link Desktop Extension**.

---

## License
[MIT](LICENSE)
