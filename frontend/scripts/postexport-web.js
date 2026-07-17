// Post-process the Expo web export so the deployed site has a full favicon +
// PWA/home-screen icon set. Expo's metro web export only emits a favicon,
// theme-color, and description — it does not produce a web manifest or an
// apple-touch-icon, which iOS "Add to Home Screen" and Android install need.
//
// This script is pure Node (no dependencies) and runs after `expo export`
// (see Dockerfile). It copies the pre-rendered icons from assets/ into the
// export root and injects the corresponding <head> tags into index.html.

const fs = require("fs");
const path = require("path");

const dist = path.resolve(__dirname, "..", "dist");
const assets = path.resolve(__dirname, "..", "assets");

const APP_NAME = "Fantasy Volleyball";
const SHORT_NAME = "Fantasy VB";
const DESCRIPTION =
  "Draft real volleyball players, set lineups, and compete in weekly leagues.";
const THEME = "#FF5C35";
const BACKGROUND = "#0A0E17";

// 1. Copy predictably-named icons to the export root (Expo's own hashed asset
//    names aren't referenceable, so we ship our own).
const copies = [
  "apple-touch-icon.png",
  "favicon.svg",
  "pwa-192.png",
  "pwa-512.png",
];
for (const f of copies) {
  fs.copyFileSync(path.join(assets, f), path.join(dist, f));
}

// 2. Write the web app manifest.
const manifest = {
  name: APP_NAME,
  short_name: SHORT_NAME,
  description: DESCRIPTION,
  lang: "en",
  start_url: "/",
  scope: "/",
  display: "standalone",
  orientation: "portrait",
  theme_color: THEME,
  background_color: BACKGROUND,
  icons: [
    { src: "/pwa-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};
fs.writeFileSync(path.join(dist, "manifest.json"), JSON.stringify(manifest, null, 2));

// 3. Inject the head tags Expo doesn't emit, just before </head>.
const indexPath = path.join(dist, "index.html");
let html = fs.readFileSync(indexPath, "utf8");

const tags = [
  '<link rel="icon" type="image/svg+xml" href="/favicon.svg" />',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
  '<link rel="manifest" href="/manifest.json" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  `<meta name="apple-mobile-web-app-title" content="${APP_NAME}" />`,
  '<meta name="mobile-web-app-capable" content="yes" />',
].join("\n    ");

if (!html.includes('rel="manifest"')) {
  html = html.replace("</head>", `    ${tags}\n  </head>`);
  fs.writeFileSync(indexPath, html);
  console.log("postexport-web: injected PWA head tags + manifest + icons");
} else {
  console.log("postexport-web: head already processed, skipping injection");
}
