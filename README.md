# BuildsByVic website

Source for [buildsbyvic.com](https://buildsbyvic.com), a custom PC build and computer repair business in Tampa, FL. Static HTML on GitHub Pages, in English and Spanish. Whatever is on `main` is live a minute or two after a push.

## How it fits together

| Piece | Where |
|---|---|
| English pages | `*.html` and `guides/*.html` |
| Spanish pages | `es/`, **generated**, never edited by hand |
| Spanish text | `tools/es.json` (`text` for plain lines, `blocks` for paragraphs with links, `meta` for titles and descriptions) |
| Header, footer, shared `<head>` | `tools/partials/`, copied into every page between the `<!-- shared:... -->` markers |
| Styles | `css/style.css`. The build copies the rules each page uses into that page, so run it after every change |
| Link previews | `assets/img/og/`, one picture per page and language, drawn by `tools/previews.cjs` |
| Scripts | `js/main.js` (every page), `js/book.js`, `js/track.js`, `js/portfolio.js` |
| Booking | Cal.com calendars (`buildsbyvic/pc-services-consultation` and `buildsbyvic/custom-gaming-pc-consult`) |
| Forms | Formspree, sent in the background, then `thanks.html` |
| Repair tracker | Private Google Sheet through `RepairLookup.gs` |
| Analytics | Google Analytics and Umami. Calls, texts, emails, booking clicks and sent forms are counted as events. Google Analytics waits for the first touch or scroll, or 4 seconds |

## Making a change

1. Edit the English page, a partial, or `tools/es.json`.
2. `python3 tools/site.py build` copies the shared parts, writes `es/`, and updates `sitemap.xml`.
3. `python3 tools/site.py check` looks for broken links, missing Spanish, bad titles, invalid structured data and more.
4. Preview with `python3 -m http.server 8080`, then commit. See `CLAUDE.md` for the push rules.

There is nothing to install: the tool only needs Python 3. The one exception is `tools/previews.cjs`, which needs Playwright. Run it after changing a page's headline or adding a page.

## Good to know

- **Links to a service:** `book.html?service=drive` opens the calendar with that service named in the booking notes. The keys are listed in `book.html`. `book.html#custom-build` opens the custom build tab.
- **Old `?lang=es` links** still work and go to the matching page in `es/`.
- **Portfolio photos** are named after the build (`rayo.webp`), never the client. Each has a 600px copy (`rayo-600.webp`) for the grid. The home page prints use square copies (`tidal-sq-540.webp`). Builds can be linked directly, like `portfolio.html#rayo`.
- **Desktop zoom:** pages are wrapped in `.zoom-wrap`, which draws everything 25% larger above 860px.
- **Repair tracker privacy:** the script returns only status, start date and expected date, and only when the ticket number and the phone or email match. It gives the same answer for a wrong ticket and a wrong contact, so nobody can fish for valid tickets. To redeploy it, follow the steps at the top of `RepairLookup.gs` and paste the new address into `js/track.js`.
- **Logo:** `assets/img/logo.svg` is the clean vector version. `logo-email*.png` are for email signatures and aren't used on the site.
