#!/usr/bin/env python3
"""Draws the circuit-board artwork beside the pages on wide screens.

    python3 tools/circuit.py

Writes circuit-left.svg, circuit-right.svg and circuit-routes.json (the paths
the light pulses in js/circuit.js follow) to assets/img/decor/. Each tile
joins its own top edge, so it repeats down a page with no visible seam.
Change the numbers in SIDES for a different layout. Not part of `site.py build`.
"""
import json
import math
import random
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "assets/img/decor"
W, H = 640, 1800          # tile size; x = 0 is the outer edge of the screen
PITCH = 13                # space between parallel traces
SIDES = {"left": 11, "right": 29}
DIRS = {"h": (1, 0), "d": (1, 1), "u": (1, -1), "s": (0, 1), "n": (0, -1)}


def seg_dist(a, b, c, d):
    """Shortest distance between segments ab and cd."""
    def side(p, q, r):
        return (q[0]-p[0])*(r[1]-p[1]) - (q[1]-p[1])*(r[0]-p[0])

    def pt(p, q, r):
        dx, dy = r[0]-q[0], r[1]-q[1]
        n = dx*dx + dy*dy
        t = max(0, min(1, ((p[0]-q[0])*dx + (p[1]-q[1])*dy) / n)) if n else 0
        return math.hypot(p[0]-q[0]-t*dx, p[1]-q[1]-t*dy)
    if side(a, b, c)*side(a, b, d) < 0 and side(c, d, a)*side(c, d, b) < 0:
        return 0
    return min(pt(a, c, d), pt(b, c, d), pt(c, a, b), pt(d, a, b))


def offset(pts, dist):
    """Parallel copy of a polyline, so bundled traces keep equal spacing."""
    norm = []
    for a, b in zip(pts, pts[1:]):
        n = math.hypot(b[0]-a[0], b[1]-a[1])
        norm.append((-(b[1]-a[1])/n, (b[0]-a[0])/n))
    out = [(pts[0][0]+norm[0][0]*dist, pts[0][1]+norm[0][1]*dist)]
    for i in range(1, len(pts)-1):
        (x1, y1), (x2, y2) = norm[i-1], norm[i]
        k = dist / (1 + x1*x2 + y1*y2)
        out.append((pts[i][0]+(x1+x2)*k, pts[i][1]+(y1+y2)*k))
    out.append((pts[-1][0]+norm[-1][0]*dist, pts[-1][1]+norm[-1][1]*dist))
    return out


def walk(start, steps):
    pts = [start]
    for d, n in steps:
        dx, dy = DIRS[d]
        k = n if dx*dy == 0 else n/math.sqrt(2)
        pts.append((pts[-1][0]+dx*k, pts[-1][1]+dy*k))
    return pts


class Board:
    def __init__(self, seed):
        self.r = random.Random(seed)
        self.used = []        # (a, b, half width)
        self.traces, self.pads, self.parts = [], [], []

    def free(self, segs, gap=5.5):
        for a, b, w in segs:
            for c, d, v in self.used:
                for s in (-H, 0, H):
                    c2, d2 = (c[0], c[1]+s), (d[0], d[1]+s)
                    if (min(a[0], b[0])-max(c[0], d[0]) > 30 or min(c[0], d[0])-max(a[0], b[0]) > 30 or
                            min(a[1], b[1])-max(c2[1], d2[1]) > 30 or min(c2[1], d2[1])-max(a[1], b[1]) > 30):
                        continue
                    if seg_dist(a, b, c2, d2) < w+v+gap:
                        return False
        return True

    def bundle(self, pts, n, ends="mix", trim=26, pads=True):
        """n parallel traces, finishing at staggered lengths."""
        r, new, segs = self.r, [], []
        order = [abs(i-(n-1)/2) for i in range(n)] if ends == "arrow" else [i if ends == "down" else n-1-i for i in range(n)]
        for i in range(n):
            p = offset(pts, (i-(n-1)/2)*PITCH)
            (x1, y1), (x2, y2) = p[-2], p[-1]
            ln = math.hypot(x2-x1, y2-y1)
            cut = order[i]*trim if pads else 0
            if cut > ln-16:
                return False
            p[-1] = (x2-(x2-x1)/ln*cut, y2-(y2-y1)/ln*cut)
            new.append(p)
            segs += [(a, b, 1) for a, b in zip(p, p[1:])]
            if pads:
                segs.append((p[-1], p[-1], 5.5))
        if any(q[0] > W-20 for p in new for q in p) or not self.free(segs):
            return False
        self.used += segs
        weight = "b" if n > 2 else r.choice("aab")
        for p in new:
            self.traces.append((p, weight))
            if pads:
                self.pads.append((p[-1], r.choices(("ring", "dot", "amber"), (64, 35, 1))[0]))
        return True

    def chip(self, x, y, pins):
        """A square chip with traces fanning out of its four sides."""
        s = (pins+1)*PITCH
        body = [((x, y+t), (x+s, y+t), 12) for t in range(0, s+1, 10)]
        self.used += body
        self.parts.append(("chip", x, y, s, pins))
        cx, cy = x+s/2, y+s/2
        self.used, keep = [], self.used
        ok = [
            self.bundle([(-20, cy), (x-8, cy)], pins, pads=False),
            self.bundle(walk((x+s+8, cy), [("h", 60), ("u", 90), ("h", 150)]), pins, "down", 22),
            self.bundle(walk((cx, y-8), [("n", 40), ("u", 70), ("n", 90)]), pins, "up", 14),
            self.bundle(walk((cx, y+s+8), [("s", 40), ("d", 70), ("s", 90)]), pins, "down", 14),
        ]
        self.used += keep
        assert all(ok)

    def cap(self, x, y):
        a, b = (x, y), (x+16, y)
        if self.free([(a, b, 7)], 6):
            self.used.append((a, b, 7))
            self.parts.append(("cap", x, y))

    def fill(self):
        r = self.r
        shapes = ["hdh", "huh", "dh", "uh", "hd", "hu", "h", "hdhuh", "huhdh", "dhd", "uhu"]
        for size, tries in ((5, 160), (4, 260), (3, 500), (2, 900), (1, 2600)):
            for _ in range(tries):
                shape = r.choice(shapes)
                steps = []
                for i, d in enumerate(shape):
                    last = i == len(shape)-1
                    steps.append((d, r.randrange(30, 120) + (size*16 if last else 0)))
                self.bundle(walk((-20, r.randrange(H)), steps), size,
                            r.choice(("up", "down", "arrow")), r.choice((14, 20, 26)))
        for _ in range(900):          # short links floating between the long runs
            x = r.triangular(60, W-150, 120)
            shape = r.choice(("hdh", "huh", "hd", "uh", "h"))
            pts = walk((x, r.randrange(H)), [(d, r.randrange(24, 80)) for d in shape])
            start = (pts[0], pts[0], 5.5)
            if self.free([start]) and self.bundle(pts, 1):
                self.used.append(start)
                self.pads.append((pts[0], "ring"))
        for _ in range(110):
            self.cap(r.triangular(20, W-160, 90), r.randrange(H))

    def svg(self):
        f = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")
        paths = {"a": [], "b": []}

        def copies(lo, hi):
            return [s for s in (-H, 0, H) if hi+s > -8 and lo+s < H+8]
        for p, w in self.traces:
            for s in copies(min(q[1] for q in p), max(q[1] for q in p)):
                paths[w].append("M" + "L".join(f"{f(x)} {f(y+s)}" for x, y in p))
        kinds = {"ring": [], "dot": [], "amber": []}
        for (x, y), k in self.pads:
            for s in copies(y-6, y+6):
                kinds[k].append(f'<use href="#{k[0]}" x="{f(x)}" y="{f(y+s)}"/>')
        parts = []
        for part in self.parts:
            if part[0] == "cap":
                _, x, y = part
                for s in copies(y-6, y+6):
                    parts.append(f'<use href="#c" x="{f(x)}" y="{f(y+s)}"/>')
            else:
                _, x, y, s, n = part
                pins = ""
                for i in range(n):
                    t = (i+1)*PITCH
                    pins += (f"M{f(x-9)} {f(y+t)}h9M{f(x+s)} {f(y+t)}h9"
                             f"M{f(x+t)} {f(y-9)}v9M{f(x+t)} {f(y+s)}v9")
                parts.append(
                    f'<path d="{pins}" stroke-width="5" opacity=".75"/>'
                    f'<rect x="{x}" y="{y}" width="{s}" height="{s}" rx="5" fill="#0E1621" stroke-width="1.5"/>'
                    f'<rect x="{x+11}" y="{y+11}" width="{s-22}" height="{s-22}" rx="3" fill="#2CA1F0" fill-opacity=".07" stroke-width="1" stroke-opacity=".45"/>'
                    f'<circle cx="{x+20}" cy="{y+20}" r="2.6" fill="#2CA1F0" stroke="none"/>')
        nl = "\n"
        return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" fill="none" stroke="#2CA1F0" stroke-linejoin="round" stroke-linecap="round">
<defs>
<g id="r"><circle r="8" fill="#2CA1F0" fill-opacity=".1" stroke="none"/><circle r="4.2" fill="#0A0D12" stroke-width="1.8"/></g>
<g id="d"><circle r="9" fill="#2CA1F0" fill-opacity=".14" stroke="none"/><circle r="4.2" fill="#2CA1F0" stroke="none"/></g>
<g id="a"><circle r="10" fill="#FF8A3D" fill-opacity=".16" stroke="none"/><circle r="4.2" fill="#FF8A3D" stroke="none"/></g>
<g id="c" stroke-width="1.3"><rect x="-4" y="-5" width="7" height="10" rx="1.5" fill="#2CA1F0" fill-opacity=".45"/><rect x="13" y="-5" width="7" height="10" rx="1.5" fill="#2CA1F0" fill-opacity=".45"/><path d="M3 -5H13M3 5H13" stroke-opacity=".5"/></g>
</defs>
<path stroke-width="1.5" stroke-opacity=".5" d="{''.join(paths['a'])}"/>
<path stroke-width="1.8" stroke-opacity=".72" d="{''.join(paths['b'])}"/>
<g>{nl.join(parts)}</g>
<g>{''.join(kinds['ring'])}{''.join(kinds['dot'])}{''.join(kinds['amber'])}</g>
</svg>
"""


def routes(board):
    """Traces long enough for a light pulse, as flat [x, y, x, y, ...] lists."""
    ends = {p for p, _ in board.pads}
    out = []
    for p, _ in board.traces:
        length = sum(math.dist(a, b) for a, b in zip(p, p[1:]))
        if length > 110 and p[-1] in ends:
            out.append([round(v) if v == int(v) else round(v, 1) for q in p for v in q])
    return out


def main():
    paths = {}
    for side, seed in SIDES.items():
        b = Board(seed)
        b.chip(58, 420 if side == "left" else 1060, 5)
        b.fill()
        art = b.svg()
        (OUT / f"circuit-{side}.svg").write_text(art)
        paths[side] = routes(b)
        print(side, len(b.traces), "traces", len(art)//1024, "KB")
    (OUT / "circuit-routes.json").write_text(json.dumps(paths, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
