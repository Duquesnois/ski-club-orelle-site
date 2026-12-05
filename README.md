# Ski Club Alpin d’Orelle

## Build

Run `npm install` then `npm run build`. The generated static website is in `dist/`. The build reads the Pages CMS front matter files under `content/`, keeps the existing HTML pages and site assets, renders the homepage fields, lists published posts on `presse.html`, and creates one HTML page per post. Posts with `draft: true` are excluded.

## Cloudflare Pages project `ski-club-orelle-site`

The Cloudflare Pages dashboard is configured for the repository `Duquesnois/ski-club-orelle-site`, production branch `main`, automatic deployments enabled, and no custom domains attached. For this staging project use:

- Framework preset: None
- Root directory: `/` (repository root)
- Build command: `npm run build`
- Build output directory: `dist`
- Node.js: `.node-version` pins `22.23.4`; if needed, set `NODE_VERSION` to `22.23.4` in the project build variables.

The project’s `ski-club-orelle-site.pages.dev` address is the staging destination. Do not change the production branch, add domains, or disconnect the GitHub repository. Build settings only affect the next deployment. Confirm the staging result before making any change to other projects or domains.

## Pages CMS

The root `.pages.yml` is already connected to `content/pages`, `content/posts`, `data/site.yml`, and `data/design.yml`. The homepage hero photo field can select images from `/images`; the initial hero now uses `/images/IMG_6630.jpeg`. The site information file and the color/font/button design file contain the current values as editable starting points.
