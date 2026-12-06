<div align="center">
  <img src="public/icons/icon-192.png" alt="Showly for YouTube Purple Logo" width="88" height="88" />
  <h1>Showly for YouTube</h1>
  <p><strong>A personal YouTube memory vault, thought-evolution journal, and mindful social wrapper—inspired by Showly.</strong></p>

  <p>
    <a href="https://showly-youtube.vercel.app"><img src="https://img.shields.io/badge/Live_PWA-showly--youtube.vercel.app-9333ea?style=for-the-badge" alt="Live App" /></a>
    <a href="https://github.com/sachinkarhana062-ux/showly-youtube/releases/latest"><img src="https://img.shields.io/badge/Download-Android_APK-7e22ce?style=for-the-badge&logo=android&logoColor=white" alt="Download APK" /></a>
    <a href="https://github.com/sachinkarhana062-ux/showly-youtube/discussions"><img src="https://img.shields.io/badge/GitHub-Discussions-6b21a8?style=for-the-badge&logo=github" alt="Discussions" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-27272a?style=for-the-badge" alt="MIT License" /></a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Next.js-16_App_Router-000000?logo=next.js" alt="Next.js" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Firebase-Auth_%2B_Firestore-FFCA28?logo=firebase&logoColor=black" alt="Firebase" />
    <img src="https://img.shields.io/badge/PWA-Installable-9333ea" alt="PWA" />
  </p>
</div>

---

## Why Showly for YouTube?

YouTube tells you *what* you clicked, not **what you thought at the time**, **how many times and when you rewatched it**, **what your friends rated it**, or **how your understanding changed months later**. Showly for YouTube turns any YouTube video into a personal, searchable memory capsule.

---

## Screenshots

| Watch & Memory Log | Video Ratings, Notes & Categories | Explore Mindful Categories |
| :---: | :---: | :---: |
| <img src="docs/screenshots/home.png" alt="Showly for YouTube Home Screen" width="280" /> | <img src="docs/screenshots/watch-controls.png" alt="Ratings, Watch History, Notes and Categories" width="280" /> | <img src="docs/screenshots/explore-categories.png" alt="Subreddit-style Explore Categories" width="280" /> |

---

## Core Features

1. **Follow Friends with Granular Privacy & Access Remarks (`/profile` & `/feed`)**
   - Claim a unique `@username` and send/accept follow requests.
   - Choose per-user privacy: **All Followers**, **Selected Only**, or **Private**.
   - Transparent **Privacy Remark Badges** explain whether a friend allows full follower access, selected friends only, or restricted watch history for privacy reasons.
2. **Personal 0–10 Ratings + Following Ratings (`/` & `/feed`)**
   - Private `0–10` ratings that never affect YouTube's algorithm or creator metrics.
   - Tracks `ratingHistory` over time and shows what friends you follow rated the video right below the player.
3. **Private & Follower-Only Reflections (`/` & `/feed`)**
   - Write timestamped notes scoped to **Only Me** or **Followers Only**, capturing your active rating snapshot (`ratingSnapshot`).
   - Switch between **My Notes** and **Following Opinions** directly under any video.
4. **Automatic Watch History & Rewatch Counter (`/`)**
   - Auto-logs a watch entry after 30 seconds of active playback (`watch_logs`).
   - Shows `"Last watched: [Day, Date & Time] • Watched X times"` by default, with a modal displaying the full chronological history.
5. **Subreddit-Style Categories & Anti-Bullying Accuracy Voting (`/explore` & `/c/[slug]`)**
   - Curated topics (`c/fun-and-educational`, `c/fun-and-fitness`, `c/philosophy-and-life`, `c/learning-and-daily-vlog`, `c/deep-focus-and-tech`, `c/mindfulness-and-habits`) plus custom `c/<slug>` creation.
   - Transactional `+1` / `-1` accuracy voting (`"Accurate?"`) with `-3` auto-collapse into `"Low-confidence tags"`—never shaming individual users.
6. **Memory Vault & "Then vs. Now" Evolution (`/vault`)**
   - `Fuse.js` fuzzy search across titles, old notes (with highlighted snippets), and category recall cues.
   - Dual-range `0–10` slider, category filters, **Then vs. Now** side-by-side reflection comparison, **Full Mindset Timeline**, and **JSON / Markdown export**.
7. **Multi-Layer Automatic History Sync (Chrome Extension, OAuth, Android Deep-Links & Takeout ZIP)**
   - **Cross-Device Chrome Extension (`extension/`):** Passively logs `youtube.com` / `m.youtube.com` / `music.youtube.com` active watches (`30s+`) AND periodically pulls your **Google Chrome Sync history (`chrome.history`)** every 15 minutes across linked desktop & mobile browsers.
   - **YouTube OAuth Sync:** Browse **Subscriptions**, **Liked Videos** (with 1-click *Sync Liked to Vault*), and **Playlists** inside Showly.
   - **Direct Google Takeout ZIP Importer:** Drop `takeout-*.zip`, `watch-history.json`, or `watch-history.html` from `takeout.google.com` straight into `/vault`—no unzipping required.

---

## Install & Download

- **Web / PWA:** Open **[https://showly-youtube.vercel.app](https://showly-youtube.vercel.app)** → Chrome **Install app** (Android) or Safari **Share → Add to Home Screen** (iPhone/iPad).
- **Android APK:** Download **[`showly-youtube.apk`](https://github.com/sachinkarhana062-ux/showly-youtube/releases/latest)** from GitHub Releases (borderless Trusted Web Activity verified via `/.well-known/assetlinks.json`, supporting both Android **Share → Showly YT** and **Open with → Showly YT** for YouTube URLs).
- **Desktop Chrome Extension:**
  1. Open `chrome://extensions` and enable **Developer mode**.
  2. Click **Load unpacked** and pick the [`extension/`](extension) folder.
  3. Open `/profile` in Showly while signed in and click **Link Desktop Extension**.

---

## Self-Host Locally

```bash
git clone https://github.com/sachinkarhana062-ux/showly-youtube.git
cd showly-youtube
npm install
cp .env.local.example .env.local
```

1. Fill `.env.local` with your Firebase Web App `NEXT_PUBLIC_FIREBASE_*` keys.
2. Enable **Google Sign-In**, **Cloud Firestore**, and **YouTube Data API v3** in Firebase / Google Cloud Console.
3. Deploy `firestore.rules` and `firestore.indexes.json` to your Firebase project.
4. Start the app:
   ```bash
   npm run dev
   ```

---

## Contributing

Contributions, bug reports, and feature ideas are very welcome! Check [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, or start a thread in [GitHub Discussions](https://github.com/sachinkarhana062-ux/showly-youtube/discussions).

## License

[MIT](LICENSE)
