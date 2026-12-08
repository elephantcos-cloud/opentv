# OpenTV

A fast, installation-free live TV web player for free, publicly available channels (HLS). Channel data is built from the public [iptv-org API](https://github.com/iptv-org/api) and refreshed daily by GitHub Actions.

## Deploy to GitHub Pages

1. Create a GitHub repository and upload or push the files in this project to its `main` branch.
2. In the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
3. Open **Actions → Deploy to GitHub Pages**. The first deployment starts on a push to `main`; you can also run it with **Run workflow**.
4. When the workflow succeeds, open the published link shown in the workflow run or under **Settings → Pages**.

The workflow builds fresh channel data, publishes the `site/` directory, and refreshes it every day at **03:00 UTC**. It requires no build service or repository secrets.

## Run locally

Node.js 18 or newer is required to rebuild channel data. Generated JSON is included in this package so the site can also be previewed immediately.

```bash
node scripts/build-data.mjs        # Optional: fetch and regenerate site/data/
cd site && python3 -m http.server  # open http://localhost:8000
```

## Controls

| Action | Touch | Keyboard / mouse |
|---|---|---|
| Brightness | swipe up/down on the left half | — |
| Volume | swipe up/down on the right half | ↑ ↓ or mouse wheel |
| Next / previous channel | swipe left / right | N / P, Page Down / Up |
| Show controls | tap | move mouse |
| Fullscreen | double-tap | F or double-click |
| Channel list | ☰ button | C |
| Mute / play | buttons | M / Space |

Brightness is applied to the video image (browsers cannot change device brightness). iOS Safari keeps volume under hardware-button control. Favorites, recent channels, volume, brightness and theme are remembered in the browser.

Only add streams you have the right to watch.
