# AarogyaSeva PWA Implementation

## Manifest & Icons
- `frontend/public/manifest.webmanifest`: `name: "AarogyaSeva — Community Healthcare Help"`, `display: "standalone"`, `start_url: "/"`, `theme_color: "#004526"`, `background_color: "#FBF7F0"`, `192x192`, `512x512`, `maskable 512x512`, `svg` icons, and `shortcuts` (`Ask Sevak`, `Health Vault`).

## Service Worker & Cache Privacy (`frontend/public/sw.js`)
- Caches static shell & Vite build assets (`CACHE_NAME = 'aarogyaseva-shell-v1'`).
- Strictly excludes `/api/*`, `NEVER_CACHE_PATH_PREFIXES`, and any request with an `Authorization` header so private patient records and tokens are never cached.
- Supports `SKIP_WAITING` update activation and `CLEAR_STATIC_CACHE`.

## Install, Update & Offline UX (`frontend/src/components/PwaControls.tsx`)
- Registers `/sw.js`, listens for `beforeinstallprompt` to show an **Install AarogyaSeva App** prompt on supported Android browsers, displays an **Update** banner when a new SW version is waiting, and displays a top **Offline** banner when `navigator.onLine` is false.

## Push Notifications Status
- Zero-cost browser Web Push requires VAPID keys (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`). Not yet configured in Railway; no paid push service is used.
