# Redirect Mapper

Match the URLs of an old site to those of its replacement, then export the 301 redirects.

**[Try it online](https://anaselha.github.io/redirect-mapper/)**

![Both URL lists above the share of redirects that are ready and the pairs to confirm](screenshot.png)

Site migrations lose traffic when old pages lead to a 404. Pairing a few hundred URLs by hand is slow, so this makes the first pass and shows you which pairs to check.

## What it does

- Compares slugs by shared words and spelling, ignoring accents, file extensions and filler words in English and French
- Puts doubtful pairs first, highlights the words that matched, and lets you confirm or change any of them
- Exports Apache `RedirectMatch` rules, nginx `location` blocks, or a CSV

## Good to know

- Apache and nginx rules match on the path only. If old URLs differ just by their query string, one rule is written for the path. The CSV keeps all of them.
- It compares URLs, not page content. A page that was renamed completely will show under "No new page found".
- Test the rules on a staging site before using them in production.

## Run it

Download the repo and open `index.html`. There is nothing to install or build, and nothing you enter leaves your browser. Your work is saved there, so a reload does not lose it. The typefaces load from the web; offline, your system font takes over.

## Develop

- `core.js` holds the logic and does not touch the page
- `app.js` is the interface, `ui.js` its shared helpers
- `npm test` runs the tests (Node 20 or later, no dependencies)

## License

MIT
