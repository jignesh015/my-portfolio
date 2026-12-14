# Editing the portfolio

All editorial content lives in `src/content/`. Edit these JSON files without changing components:

- `portfolio.json`: public identity, workstation image paths, professional case studies, experience, education, and the CV filename. The build creates shareable static pages for each case study. Replace the public PDF when updating the downloadable CV.
- `site.json`: shared game preview labels and the personal note, along with the previous site's archived presentation copy.
- `games.json`: games in display order. Each record needs a unique `id`, `title`, `description`, `url`, local `gif`, `poster`, and `video` paths, and image `alt` text. Keep the MP4 preview under 400 KB. `category` and `credit` are optional. `sourceGif` records the original itch.io asset URL.
- `socials.json`: labels, URLs, and icon keys (`github`, `linkedin`, `itch`, or `email`). Use a `mailto:` URL for email links. Remove a record to remove that social link.

Use double-quoted strings and commas between JSON records. To add a game, duplicate a record, set a unique ID, and add its media under `public/images/games/`. Asset paths are relative to `public/`. The record order controls the gallery list.

Run `pnpm build` after changing content to regenerate the static pages. The build checks types, IDs, links, local assets and the initial and deferred transfer budgets. `pnpm dev` starts a local editing preview. The production build lives in `dist/` and includes readable HTML before JavaScript runs.

Theme colors and layout values for the workstation are in `src/portfolio.css`. Content JSON controls words and assets. Do not add private contact details or secrets to public content.

## Hero artwork

The current asset is a minimal vector-style raster illustration, delivered as responsive WebP images. Steam is a separate animated SVG overlay, not baked into the artwork. When replacing the art, update its paths and alternative text in `site.json`; adjust `.coffee-steam` in CSS if the mug moves.

## Asset provenance

Hero generated using the built-in image-generation tool from the user's portrait. Final brief: minimal flat vector-style caricature, short hair and glasses, simple T-shirt, facing the monitor while working; coffee brown palette, plants, warm bulbs, no static steam. Original rejected realistic and detailed variants are not shipped. Exact final prompt is recorded in `docs/hero-prompt.md`.

Game GIFs are original public itch.io cover assets, preserved byte-for-byte. The optional `scripts/prepare-media.py` utility downloads `sourceGif` URLs and extracts static WebP first frames; it needs Python and Pillow. Content changes do not require running this utility unless adding or replacing media.

## About and decorations

Edit `site.json` → `about` for the eyebrow, heading, two paragraphs, portrait alt text and responsive image paths. The current experience statement was supplied by the user on 2026-09-12; update it manually as needed.

`artefacts.json` stores stable IDs, image paths, work/about section, decorative semantic status, left/right anchor, size, vertical position, opacity, rotation, motion and narrow-screen visibility. `mobile: "hide"` skips loading at widths up to 1100px; `edge` keeps the small edge treatment. CSS further constrains sizes so artwork stays outside content. Botanical work rotations are held neutral to preserve these clear lanes. After changing placements, run the About browser checks as well as the build.

Production images are in `public/images/artefacts/` and `public/images/profile/`. Exact built-in image-generation prompts and asset provenance are in `docs/about-assets/`. No decoration URLs appear in initial HTML; do not add image preloads or CSS backgrounds for them.
