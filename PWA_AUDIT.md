# AarogyaSeva 2.0 — PWA Audit

## 1. Existing Assets
- `frontend/public/manifest.webmanifest`: Valid manifest with `name`, `short_name`, `start_url: "/"`, `display: "standalone"`, `theme_color: "#004526"`, `background_color: "#FBF7F0"`, and `192x192`, `512x512`, `maskable 512x512`, `svg` icons.
- `frontend/public/sw.js`: Registered service worker with static shell caching and strict exclusion of `/api/*` and `Authorization`-bearing requests.
- `frontend/index.html`: Links `manifest.webmanifest`, `apple-touch-icon`, `favicon.svg`, and `theme-color`.

## 2. Gaps to Address in Phase 8
1. **Install Prompt & App Shortcuts:** Add `shortcuts` to `manifest.webmanifest` and an in-app **Install App** prompt (`beforeinstallprompt`) when supported by Android Chrome/Edge.
2. **Service Worker Registration & Update UX:** Ensure `sw.js` is registered cleanly in `main.tsx` / `App.tsx`, detects waiting updates, and offers a one-tap **Update Available — Reload** banner without serving stale auth pages.
3. **Offline Fallback:** Provide a clear offline indicator and retry action when `navigator.onLine === false`, while keeping online-only AI/clinical features explicitly marked unavailable offline.
4. **Web Push Notifications:** Add optional VAPID-based Web Push subscription API (`/api/v1/notifications/push/*`) using zero-cost browser push, clearly reporting when `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` are not yet configured.
