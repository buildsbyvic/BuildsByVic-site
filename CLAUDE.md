# CLAUDE.md

Project-specific instructions for Claude Code when working in this repo.

## Git rules

- **Never run `git push` without asking the user for explicit confirmation first, every time.** Each push needs its own confirmation, even if an earlier one was approved in the same session.
- **One exception, given by Vic on 2026-12-29:** the scheduled SEO and upkeep updates may push to `main` without asking. That covers titles, descriptions, headings, structured data, sitemap, internal links, wording fixes, image and speed work, accessibility fixes, broken links, and new or updated guides.
- The exception does **not** cover prices, services offered, policies, warranty terms, service area, contact details, claims about Vic, client reviews, redesigns, or deleting pages. Ask first for those.

## Working on the site

- Edit the English pages (`*.html`, `guides/*.html`), `tools/partials/`, and `tools/es.json`. Never edit `es/` by hand.
- After any change run `python3 tools/site.py build`, then `python3 tools/site.py check`. Don't commit until the check says "all clear".
- New English text needs a Spanish entry in `tools/es.json` (Cuban Spanish, "tú" form).
- Parts policy: clients buy their own parts. Vic advises and only sells parts already on the shelf. Never write that Vic sources or supplies parts.
- Never invent experience, statistics, reviews, or results.
