#!/usr/bin/env python3
"""BuildsByVic site tool. Python standard library only.

  python3 tools/site.py build   Sync the shared head/header/footer into every
                                English page, write the Spanish pages in /es/,
                                and rewrite sitemap.xml.
  python3 tools/site.py check   Look for broken links, missing translations,
                                bad titles/descriptions, invalid structured
                                data, images without sizes, and stale output.

Edit the English pages and tools/es.json. Never edit /es/ by hand: it is
overwritten by every build. The finished files are plain HTML, so GitHub Pages
still serves the repo as-is.
"""
import html
import json
import re
import subprocess
import sys
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://buildsbyvic.com"
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
ATTRS = {"alt", "aria-label", "placeholder", "title", "data-sending", "data-text", "data-done"}
NOINDEX = {"404.html", "thanks.html"}
NO_SPANISH = {"404.html"}
# Words that are the same in both languages, so they need no entry in es.json
SAME = {"BuildsByVic", "Rayo", "Prism", "Amethyst", "Tidal", "Glacier", "Arctic Bloom", "Midnight", "Fortune",
        "Ember", "Windows", "FAQ", "Instagram", "TikTok", "YouTube", "Facebook", "buildsbyvic@gmail.com"}


def pages():
    return sorted(p.relative_to(ROOT).as_posix() for g in ("*.html", "guides/*.html") for p in ROOT.glob(g))


def url_path(page, lang="en"):
    path = "/" + re.sub(r"(^|/)index\.html$", r"\1", page)
    return ("/es" + path) if lang == "es" else path


def norm(s):
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def esc(s, attr=False):
    s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return s.replace('"', "&quot;") if attr else s


def meta_of(src):
    title = re.search(r"<title>(.*?)</title>", src, re.S)
    desc = re.search(r'<meta name="description" content="([^"]*)"', src)
    return (norm(title[1]) if title else ""), (norm(desc[1]) if desc else "")


def preview_of(page, lang="en"):
    """The page's own link-preview picture, drawn by tools/previews.cjs."""
    slug = page[:-5].replace("/", "-")
    return f"assets/img/og/{slug}{'-es' if lang == 'es' and page not in NO_SPANISH else ''}.jpg"


# ---------- styles ----------
# Each page carries its own copy of the rules it uses, so it can be drawn
# without waiting for a second file. css/style.css stays the only source.

def css_rules(text):
    """Split CSS into (selector, body) pairs. Bodies stay as text."""
    out, at, depth, start = [], 0, 0, 0
    for i, c in enumerate(text):
        if c == "{":
            if not depth:
                head, start = text[at:i].strip(), i + 1
            depth += 1
        elif c == "}":
            depth -= 1
            if not depth:
                out.append((head, text[start:i]))
                at = i + 1
    return out


def css_small(body):
    parts = [d.partition(":") for d in re.split(r";(?![^(]*\))", body)]
    return ";".join(f"{k.strip()}:{re.sub(r', ', ',', re.sub(r'\\s+', ' ', v)).strip()}" for k, _, v in parts if k.strip())


def css_for(words):
    """The styles whose classes all appear in `words` (this page and the scripts)."""
    def split(sel):   # commas outside brackets
        return re.split(r",(?![^(]*\))", sel)

    def used(sel):
        sel = re.sub(r":(?:not|is|where)\([^)]*\)", "", sel)
        return all(c in words for c in re.findall(r"\.(-?[A-Za-z_][\w-]*)", sel))

    def walk(text):
        out = []
        for head, body in css_rules(text):
            head = re.sub(r"\s+", " ", head)
            if head.startswith(("@media", "@supports")):
                inner = walk(body)
                if inner:
                    out.append(f"{head}{{{inner}}}")
            elif head.startswith("@keyframes"):
                out.append(f"{head}{{{''.join(f'{h}{{{css_small(b)}}}' for h, b in css_rules(body))}}}")
            elif head.startswith("@"):
                out.append(f"{head}{{{css_small(body)}}}")
            else:
                keep = [s.strip() for s in split(head) if used(s)]
                if keep:
                    out.append(f"{','.join(keep)}{{{css_small(body)}}}")
        return "".join(out)

    css = re.sub(r"/\*.*?\*/", "", (ROOT / "css/style.css").read_text(), flags=re.S)
    css = walk(css.replace("url('../", "url('/"))
    for name in re.findall(r"@keyframes ([\w-]+)", css):
        if not re.search(rf"animation[\w-]*:[^;}}]*(?<![\w-]){name}(?![\w-])", css):
            css = re.sub(rf"@keyframes {name}\{{(?:[^{{}}]*\{{[^{{}}]*\}})*\}}", "", css)
    return css


SCRIPT_WORDS = set()
MONO = re.compile(r'class="[^"]*\b(?:price|paper|steps)\b')


def page_css(src):
    if not SCRIPT_WORDS:
        for js in (ROOT / "js").glob("*.js"):
            SCRIPT_WORDS.update(re.findall(r"[\w-]+", js.read_text()))
        SCRIPT_WORDS.add("js")
    words = {w for c in re.findall(r'class="([^"]*)"', src) for w in c.split()}
    return css_for(words | SCRIPT_WORDS)


# ---------- shared parts ----------

def shared_head(page, title, desc, css, mono, lang="en"):
    url = SITE + url_path(page, lang)
    out = []
    if page in NOINDEX:
        out.append('<meta name="robots" content="noindex">')
    else:
        out.append(f'<link rel="canonical" href="{url}">')
        for code, l in (("en", "en"), ("es", "es"), ("x-default", "en")):
            out.append(f'<link rel="alternate" hreflang="{code}" href="{SITE}{url_path(page, l)}">')
    t, d = esc(title, True), esc(desc, True)
    kind = "article" if page.startswith("guides/") and page != "guides/index.html" else "website"
    out += [
        f'<meta property="og:type" content="{kind}">',
        f'<meta property="og:locale" content="{"es_US" if lang == "es" else "en_US"}">',
        '<meta property="og:site_name" content="BuildsByVic">',
        f'<meta property="og:url" content="{url}">',
        f'<meta property="og:title" content="{t}">',
        f'<meta property="og:description" content="{d}">',
        f'<meta property="og:image" content="{SITE}/{preview_of(page, lang)}">',
        f'<meta property="og:image:alt" content="{t}">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
    ]
    if mono:   # prices and tickets use this font, so fetch it with the page
        out.append('<link rel="preload" href="/assets/fonts/jetbrains-mono.woff2" as="font" type="font/woff2" crossorigin>')
    return "\n".join(out) + "\n" + (ROOT / "tools/partials/head.html").read_text().strip().replace("{{css}}", css)


def shared_part(name, page):
    part = (ROOT / f"tools/partials/{name}.html").read_text().strip()
    if name == "header":
        here = url_path(page)
        part = part.replace("{{spanish}}", url_path("index.html" if page in NO_SPANISH else page, "es"))
        section = "/guides/" if page.startswith("guides/") else here
        part = re.sub(r'<a href="%s"(?=>)' % re.escape(section), rf'<a href="{section}" aria-current="page"', part)
    if name == "footer" and page == "book.html":
        part = re.sub(r"<!-- bar -->.*?<!-- /bar -->\n?", "", part, flags=re.S)
    return part


def fill(src, name, content):
    pattern = re.compile(rf"(<!-- shared:{name} -->\n).*?(<!-- /shared:{name} -->)", re.S)
    if not pattern.search(src):
        raise SystemExit(f"missing shared:{name} marker")
    return pattern.sub(lambda m: m[1] + content + "\n" + m[2], src, count=1)


def sync(page):
    src = (ROOT / page).read_text()
    title, desc = meta_of(src)
    src = fill(src, "header", shared_part("header", page))
    src = fill(src, "footer", shared_part("footer", page))
    return fill(src, "head", shared_head(page, title, desc, page_css(src), bool(MONO.search(src))))


# ---------- Spanish ----------

class Spanish(HTMLParser):
    """Copies a page, swapping in Spanish text and /es/ links."""

    def __init__(self, page, es):
        super().__init__(convert_charrefs=False)
        self.page, self.es = page, es
        self.out, self.buf, self.missing = [], [], []
        self.raw = None      # inside <script>/<style>
        self.block = None    # (tag, depth) while replacing a data-i18n element
        self.stack = []

    def flush(self):
        if not self.buf:
            return
        text = "".join(self.buf)
        self.buf = []
        if self.block:
            return
        if self.raw or any(s[1] for s in self.stack):
            self.out.append(text)
            return
        key = norm(text)
        if not re.search(r"[A-Za-z]{2}", key):
            self.out.append(text)
            return
        new = self.tr(key)
        if new is None:
            self.out.append(text)
        else:
            lead, tail = re.match(r"\s*", text)[0], re.search(r"\s*$", text)[0]
            self.out.append(lead + esc(new) + tail)

    def tr(self, key):
        if key in self.es["text"]:
            return self.es["text"][key]
        if key not in SAME:
            self.missing.append(key)
        return None

    def link(self, href):
        if not href.startswith("/") or href.startswith(("/assets", "/css", "/js", "/es/")):
            return href
        return "/es" + href

    def tag(self, tag, attrs):
        raw = self.get_starttag_text()
        names = dict(attrs)
        switch = "data-lang-link" in names
        for name, value in attrs:
            if not value:
                continue
            new = None
            if name in ATTRS and "data-no-i18n" not in names and re.search(r"[A-Za-z]{2}", value):
                new = self.tr(norm(value))
            elif name == "href" and tag == "a" and not switch:
                new = self.link(value)
            elif name == "value" and "data-site-lang" in names:
                new = "Español"
            if new is not None and new != value:
                raw = re.sub(rf'(\s{re.escape(name)}=")[^"]*(")', lambda m: m[1] + esc(new, True) + m[2], raw, count=1)
        return raw

    def handle_starttag(self, tag, attrs):
        self.flush()
        if self.block:
            if tag == self.block[0]:
                self.block[1] += 1
            return
        names = dict(attrs)
        self.out.append(self.tag(tag, attrs))
        if tag in ("script", "style"):
            self.raw = tag
        if tag in VOID:
            return
        self.stack.append((tag, "data-no-i18n" in names))
        if "data-i18n" in names:
            key = names["data-i18n"]
            if key in self.es["blocks"]:
                self.out.append(self.es["blocks"][key])
                self.block = [tag, 1]
            else:
                self.missing.append("block:" + key)

    def handle_startendtag(self, tag, attrs):
        self.flush()
        if not self.block:
            self.out.append(self.tag(tag, attrs))

    def handle_endtag(self, tag):
        self.flush()
        if self.block:
            if tag == self.block[0]:
                self.block[1] -= 1
            if self.block[1]:
                return
            self.block = None
        self.raw = None
        while self.stack and self.stack.pop()[0] != tag:
            pass
        self.out.append(f"</{tag}>")

    def handle_data(self, d): self.buf.append(d)
    def handle_entityref(self, n): self.buf.append(f"&{n};")
    def handle_charref(self, n): self.buf.append(f"&#{n};")

    def handle_comment(self, d):
        self.flush()
        if not self.block:
            self.out.append(f"<!--{d}-->")

    def handle_decl(self, d):
        self.flush()
        self.out.append(f"<!{d}>")


def spanish(page, src, es):
    title, desc = meta_of(src)
    p = Spanish(page, es)
    new_title, new_desc = es["meta"].get(title), es["meta"].get(desc)
    if new_title is None:
        p.missing.append("meta:" + title)
    if desc and new_desc is None:
        p.missing.append("meta:" + desc)
    new_title, new_desc = new_title or title, new_desc or desc
    body_at = src.index("<body")
    head = src[:body_at].replace('<html lang="en">', '<html lang="es">')
    head = re.sub(r"<title>.*?</title>", lambda m: f"<title>{esc(new_title)}</title>", head, flags=re.S)
    head = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m[1] + esc(new_desc, True), head)
    head = fill(head, "head", shared_head(page, new_title, new_desc, re.search(r"<style>(.*?)</style>", head, re.S)[1], bool(MONO.search(src)), "es"))

    def ld(m):
        data = translate_ld(json.loads(m[2]), es)
        return m[1] + "\n" + json.dumps(data, ensure_ascii=False, indent=1) + "\n" + m[3]
    head = re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)', ld, head, flags=re.S)
    p.feed(src[body_at:])
    p.close()
    p.flush()
    body = "".join(p.out)
    here = url_path("index.html" if page in NO_SPANISH else page)
    body = re.sub(r'<a [^>]*data-lang-link[^>]*>.*?</a>',
                  lambda m: re.sub(r'href="[^"]*"', f'href="{here}"', m[0])
                  .replace('hreflang="es"', 'hreflang="en"').replace('lang="es"', 'lang="en"')
                  .replace("Español", "English"), body, flags=re.S)
    return head + body, p.missing


def translate_ld(node, es, key=None):
    if isinstance(node, dict):
        return {k: translate_ld(v, es, k) for k, v in node.items()}
    if isinstance(node, list):
        return [translate_ld(v, es, key) for v in node]
    if key == "inLanguage":
        return "es"
    if key in ("item", "mainEntityOfPage") and isinstance(node, str) and node.startswith(SITE):
        return SITE + "/es" + (node[len(SITE):] or "/")
    if key in ("name", "description", "headline") and isinstance(node, str):
        return es["text"].get(node) or es["meta"].get(node) or node
    return node


# ---------- sitemap ----------

def strip_shared(src):
    """The page's own content, so a footer tweak doesn't count as a page update."""
    return re.sub(r"<!-- shared:(\w+) -->.*?<!-- /shared:\1 -->", "", src, flags=re.S)


def last_changed(page):
    def git(*a):
        return subprocess.run(["git", "-C", str(ROOT), *a], capture_output=True, text=True).stdout
    now = strip_shared((ROOT / page).read_text())
    if strip_shared(git("show", f"HEAD:{page}")) != now:
        return date.today().isoformat()
    old = re.search(rf"<loc>{re.escape(SITE + url_path(page))}</loc>\s*<lastmod>([\d-]+)", (ROOT / "sitemap.xml").read_text())
    return old[1] if old else (git("log", "-1", "--format=%cs", "--", page).strip() or date.today().isoformat())


def sitemap():
    rows = []
    for page in pages():
        if page in NOINDEX:
            continue
        en, es, mod = SITE + url_path(page), SITE + url_path(page, "es"), last_changed(page)
        alts = "".join(f'\n    <xhtml:link rel="alternate" hreflang="{c}" href="{u}"/>'
                       for c, u in (("en", en), ("es", es), ("x-default", en)))
        rows += [f"  <url>\n    <loc>{u}</loc>\n    <lastmod>{mod}</lastmod>{alts}\n  </url>" for u in (en, es)]
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
            'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + "\n".join(rows) + "\n</urlset>\n")


# ---------- commands ----------

def render():
    es = json.loads((ROOT / "tools/es.json").read_text())
    out, missing = {}, {}
    for page in pages():
        out[page] = sync(page)
        if page not in NO_SPANISH:
            out["es/" + page], gone = spanish(page, out[page], es)
            if gone:
                missing[page] = gone
    return out, missing


def build():
    out, missing = render()
    for path, text in out.items():
        f = ROOT / path
        f.parent.mkdir(parents=True, exist_ok=True)
        if not f.exists() or f.read_text() != text:
            f.write_text(text)
    for f in (ROOT / "es").rglob("*.html"):
        if f.relative_to(ROOT).as_posix() not in out:
            f.unlink()
    (ROOT / "sitemap.xml").write_text(sitemap())
    print(f"built {len(out)} pages")
    for page, gone in missing.items():
        for g in gone:
            print(f"  no Spanish yet  {page}: {g}")


class Audit(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links, self.ids, self.images, self.h1, self.levels = [], [], [], 0, []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.append(a["id"])
        if tag == "h1":
            self.h1 += 1
        if re.fullmatch(r"h[1-6]", tag):
            self.levels.append(int(tag[1]))
        if tag == "img":
            self.images.append(a)
        for k in ("href", "src"):
            if a.get(k):
                self.links.append(a[k])
        for part in (a.get("srcset") or "").split(","):
            if part.strip():
                self.links.append(part.split()[0])


def check():
    problems = []
    out, missing = render()
    for page, gone in missing.items():
        problems += [f"{page}: no Spanish for: {g[:90]}" for g in gone]
    for path, text in out.items():
        f = ROOT / path
        if not f.exists() or f.read_text() != text:
            problems.append(f"{path}: out of date, run build")
    audits, titles, descs = {}, {}, {}
    for path, text in out.items():
        audits[path] = a = Audit()
        a.feed(text)
    for path, text in out.items():
        a = audits[path]
        bad = lambda msg: problems.append(f"{path}: {msg}")
        name = path[3:] if path.startswith("es/") else path
        if not (ROOT / preview_of(name, "es" if path.startswith("es/") else "en")).is_file():
            bad("no preview picture, run tools/previews.cjs")
        if a.h1 != 1:
            bad(f"{a.h1} h1 headings")
        if any(y - x > 1 for x, y in zip(a.levels, a.levels[1:])):
            bad(f"heading levels skip: {a.levels}")
        for i in {i for i in a.ids if a.ids.count(i) > 1}:
            bad(f"duplicate id {i}")
        for img in a.images:
            if "alt" not in img or not img.get("width") or not img.get("height"):
                bad(f"image needs alt, width and height: {img.get('src')}")
        if name not in NOINDEX:
            title, desc = meta_of(text)
            if not 15 <= len(title) <= 65:
                bad(f"title is {len(title)} characters (aim for 15-65)")
            if not 70 <= len(desc) <= 165:
                bad(f"description is {len(desc)} characters (aim for 70-165)")
            for seen, value, what in ((titles, title, "title"), (descs, desc, "description")):
                if value in seen:
                    bad(f"same {what} as {seen[value]}")
                seen[value] = path
        for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', text, re.S):
            try:
                json.loads(block)
            except ValueError as e:
                bad(f"structured data is invalid: {e}")
        base = "/" + path
        for link in a.links:
            u = urlparse(urljoin(base, link))
            if u.scheme or u.netloc:
                continue
            target = u.path.lstrip("/")
            target = target + "index.html" if target == "" or target.endswith("/") else target
            if target not in out and not (ROOT / target).is_file():
                bad(f"broken link {link}")
            elif u.fragment and target in audits and u.fragment not in audits[target].ids:
                bad(f"no #{u.fragment} on {target}")
    print("\n".join(problems) or f"all clear: {len(out)} pages")
    return 1 if problems else 0


if __name__ == "__main__":
    command = sys.argv[1] if len(sys.argv) == 2 else ""
    if command == "build":
        build()
    elif command == "check":
        sys.exit(check())
    else:
        sys.exit(__doc__)
