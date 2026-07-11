# Branding

The **Night Court** visual identity for Fantasy Volleyball.

- **[BRANDING.md](BRANDING.md)** — the full brand guide (color, type, logo, motion, voice, and the UX conversion playbook). Canonical, and mirrored in [`../frontend/src/theme.js`](../frontend/src/theme.js).
- **[brand-guide.html](brand-guide.html)** — a standalone, visual version of the guide (open in a browser).
- **[logo/](logo/)** — SVG assets:

| File | Use |
|------|-----|
| `logomark.svg` | Primary — ember tile + volleyball mark |
| `logomark-plain.svg` | Tile-less mark, recolor via stroke |
| `wordmark.svg` | Text-only wordmark |
| `lockup.svg` | Mark + wordmark (primary full logo) |
| `app-icon.svg` | 1024×1024 store / launcher icon |
| `favicon.svg` | 64×64 browser tab |

In the app the logo is a coded component (`LogoMark` / `Wordmark` / `BrandLockup`
in [`ui.js`](../frontend/src/components/ui.js)) — no image assets required.

> One rule above all others: **one ember action per screen.** Everything else steps back.
