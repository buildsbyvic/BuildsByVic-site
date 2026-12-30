/* Draws the link-preview picture (1200 x 630) for every page, in both languages,
   from the page's own headline and one of Vic's photos.
   Run after changing a headline or adding a page:
     python3 -m http.server 8080 &   then   node tools/previews.cjs [http://localhost:8080]
   Needs Playwright. The site itself does not. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const base = process.argv[2] || 'http://localhost:8080';

// photo, and which part of it to keep in view
const PHOTO = {
  'index': ['hero-build', '50% 45%'], 'about': ['bio/bio-6-today', '78% 50%'], 'services': ['portfolio/amethyst', '50% 45%'],
  'portfolio': ['portfolio/rayo', '50% 50%'], 'custom-gaming-pc-tampa': ['portfolio/arctic-bloom', '50% 40%'], 'pc-repair-tampa': ['portfolio/tidal', '50% 45%'],
  'book': ['portfolio/midnight', '50% 45%'], 'contact': ['build-detail', '50% 50%'], 'track': ['portfolio/prism', '50% 50%'],
  'before-you-book': ['portfolio/ember', '50% 45%'], 'guides-index': ['portfolio/glacier', '50% 45%'], 'guides-pc-wont-turn-on': ['bio/bio-2-prebuilt', '20% 48%'],
  'guides-buying-gaming-pc-parts': ['portfolio/fortune', '50% 45%'], 'thanks': ['hero-build', '50% 45%'], '404': ['hero-build', '50% 45%'],
};
const pages = [...fs.readdirSync(ROOT), ...fs.readdirSync(path.join(ROOT, 'guides')).map(f => 'guides/' + f)].filter(f => f.endsWith('.html'));
const jobs = pages.flatMap(p => [[p, ''], [p, 'es/']]).filter(([p, l]) => fs.existsSync(path.join(ROOT, l, p)));

(async () => {
  const browser = await chromium.launch();
  await Promise.all([0, 1, 2, 3].map(async lane => {
    const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    for (const [page, lang] of jobs.filter((_, i) => i % 4 === lane)) {
      const slug = page.slice(0, -5).replace('/', '-');
      const headline = fs.readFileSync(path.join(ROOT, lang, page), 'utf8').match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1].trim();
      const [photo, spot] = PHOTO[slug] || PHOTO.index;
      await tab.goto(base + '/404.html', { waitUntil: 'domcontentloaded' });
      await tab.setContent(`<!DOCTYPE html><html lang="${lang ? 'es' : 'en'}"><head><base href="${base}/"><link rel="stylesheet" href="css/style.css"><style>
        body { width: 1200px; height: 630px; overflow: hidden; } body::before { display: none; }
        .text { position: absolute; inset: 0 540px 0 64px; display: flex; flex-direction: column; justify-content: center; }
        .text > img { position: absolute; top: 60px; left: 0; height: 54px; }
        h1 { font-size: ${headline.length > 40 ? 58 : 68}px; line-height: 1.1; padding-top: 44px; }
        .text p { position: absolute; bottom: 58px; font-size: 26px; font-weight: 500; color: var(--slate); }
        .photo { position: absolute; inset: 0 0 0 700px; background: url('assets/img/${photo}.webp') ${spot} / cover; }
        .bar { position: absolute; inset: 0 auto 0 694px; width: 6px; background: var(--blue); }
      </style></head><body><div class="text"><img src="assets/img/logo.svg" alt=""><h1>${headline}</h1><p>buildsbyvic.com</p></div><div class="photo"></div><div class="bar"></div></body></html>`, { waitUntil: 'load' });
      await tab.evaluate(() => document.fonts.ready);
      await tab.screenshot({ path: path.join(ROOT, 'assets/img/og', slug + (lang ? '-es' : '') + '.jpg'), type: 'jpeg', quality: 84 });
    }
  }));
  await browser.close();
  console.log(jobs.length + ' previews');
})();
