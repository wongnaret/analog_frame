# Analog Frame

A lean, 100% browser-side, mobile-first PWA for framing analog film scans and digital photos into Instagram-ready aspect ratios — complete with automatic Film/Digital EXIF detection compatible with [`fix_exif/fix_exif.ps1`](fix_exif/fix_exif.ps1), 6 modular frame templates, batch carousel editing, `@flk.analog`-style IG caption generation, and JPEG EXIF re-injection on export.

## Highlights
- **Zero Backend / Free Hosting**: Runs entirely in the browser using HTML5 Canvas 2D; ready to deploy on Firebase Hosting's free Spark tier.
- **Film + Digital Mode Auto-Detection**: Automatically separates film scans (showing `Scanner`, `Film Stock`, and `Frame No.`, defaulting `Scanner` to `Noritsu HS-1800`) from digital cameras/phones (omitting film/scanner fields and showing `Focal`, `Aperture`, `Shutter`, and `ISO`), with a manual `Film | Digital` toggle in the `Metadata` tab.
- **Instagram Aspect Ratios (2× High-Res)**: Defaults to **`3:4` Profile Grid (`2160 × 2880`)**, with `4:5` Feed (`2160 × 2700`), `1:1` Square (`2160 × 2160`), and `9:16` Story (`2160 × 3840`).
- **6 Frame Templates**: Defaults to **`Minimal Matte`**, plus `35mm Film Strip`, `Film Rebate`, `Editorial Spec Card`, `Half-Frame Single`, and `Half-Frame Diptych`.
- **Split Typography & Footer Watermark**: Mobile-readable labeled footer placing `CAMERA: ...` (line 1), `LENS: ...` (line 2), and `SCANNER: ...` (line 3, matched to `ISO` size) on the left with `FILM: ...` and `ISO: ...` on the right for film — or `CAMERA: ...` and `LENS: ...` on the left with `<FOCAL> · <APERTURE> · <SHUTTER>` and `ISO: ...` on the right for digital — paired with an editable footer watermark (`ANALOG FRAME` by default, remembered in `localStorage`).
- **No-Crop Fit + Rotation**: Keeps your full frame intact with 90° rotation support.
- **EXIF Read, Visual Tagger & Re-Inject**: Built-in **`EXIF Tagger`** mode lets you open a folder of 30–70+ hi-res JPEG scans as fast 300px thumbnails, multi-select frames (`Click`, `Shift+Click`, `Ctrl+Click`) to tag mixed lenses in one folder without splitting folders, and write EXIF losslessly back into the original JPEGs via the File System Access API (or ZIP fallback) — plus open selected photos directly in Frame Studio.
- **IG Caption Generator (`@flk.analog`)**: Dedicated `Caption` tab generates ready-to-copy minimalist English captions and up to 5 sharp, curated camera/film or digital hashtags from EXIF (matching Instagram's 5-tag limit, with optional Opening Line & Scanner toggles, editable hashtag chips, localStorage memory, and optional BYOK Gemini 3.5 Flash-Lite image analysis).
- **Mobile-First PWA**: Installable on iOS/Android, works offline, supports native **Web Share** ("Save Image") and **Batch ZIP** export.

## Quick Start
```bash
npm install
npm run dev
```

## Documentation
- [Product & Visual Design](docs/design.md)
- [System Architecture & Module Guide](docs/architecture.md)
- [User Guide (Desktop & Mobile PWA)](docs/user-guide.md)
- [Setup & Firebase Deployment](docs/setup.md)
- [Project Engineering Rules](AGENTS.md)

## License
Released under the [GNU General Public License v3.0 (GPL-3.0)](LICENSE).
