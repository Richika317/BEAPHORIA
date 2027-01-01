"""BEAPHORIA chart generator: beat-grid charts from audio features.
lanes: 0-3 = D F J K (BT), 4 = left FX, 5 = right FX.  All times sit on the 16th grid of the measured tempo."""
import pickle, json, sys, collections
import numpy as np

A = '/home/claude/an/'; OUT = '/home/claude/bephoria/charts/'
SONGS = {'s1': ('Cool tone', 3), 's2': ('As usual', 0), 's3': ('A refreshing landscape', 3.5),
         's4': ('Beyond the Sky', 0), 's5': ('Continued notes', -.5)}   # 2つ目の数字は小節の頭の位置（拍）。.5 は、低音が裏で鳴る曲で自動計測が表と裏を取り違えた分
DN = ['EASY', 'NORMAL', 'HARD', 'EXPERT']
TARGET = [1.15, 1.9, 4.0, 7.4]          # notes per second (whole song average)
G = {0: 16, 1: 8, 2: 4, 3: 2, 4: 1}     # slots between neighbours at each metric level


def level_of(s):
    return 0 if s == 0 else 1 if s == 8 else 2 if s % 4 == 0 else 3 if s % 2 == 0 else 4


def prep(sid):
    f = pickle.load(open(A + sid + '.f2.pkl', 'rb')); title, r = SONGS[sid]; T = f['T']; st = T / 4
    d0 = f['ph'] + r * T; k = 0
    while d0 - 4 * T > -0.03: d0 -= 4 * T; k += 1
    n = int((f['dur'] - 0.25 - d0) / st) // 16 * 16
    t = d0 + st * np.arange(n); nb = n // 16

    def win(arr, ta, a, b):
        o = np.zeros(n)
        for j in range(n):
            i0 = np.searchsorted(ta, t[j] - a); i1 = max(np.searchsorted(ta, t[j] + b), i0 + 1)
            if i0 < len(arr): o[j] = arr[i0:i1].max()
        return o
    tl = np.arange(len(f['low'])) / 1000
    Kn = np.clip(win(f['low'], tl, .02, .03) / 1.4, 0, 1.4); Mn = np.clip(win(f['mid'], f['t1'], .02, .03) / 2, 0, 1.4)
    Hn = np.clip(win(f['high'], f['t1'], .02, .03) / 2, 0, 1.4); Ln = np.clip(win(f['mel'], f['t2'], .03, .045), 0, 1.4)
    Kn = Kn * (.5 + .5 * np.minimum(1, Mn / .3))            # low band alone is noisy: want a click with it
    t2 = f['t2']; Hs = f['Hs']; hen = np.zeros(n); pit = np.zeros(n); pconf = np.zeros(n)
    for j in range(n):
        a = np.searchsorted(t2, t[j] + .01); b = max(np.searchsorted(t2, t[j] + max(st * .9, .06)), a + 1)
        if a >= Hs.shape[1]: continue
        sp = Hs[:, a:b].mean(1); sal = (sp[f['idx']] * f['wh']).sum(1); i = int(np.argmax(sal))
        pit[j] = np.log2(f['cand'][i]); pconf[j] = sal[i] / (np.median(sal) + 1e-9); hen[j] = f['henv'][a:b].mean()
    S = np.maximum(np.maximum(.9 * Kn, Mn), .9 * Ln)
    full = f['full']; lo_e = f['loenv']
    seg = lambda arr, b: arr[max(0, int(t[b * 16] * 1000)):int((t[b * 16] + 4 * T) * 1000)]
    loud = np.array([np.sqrt(np.mean(seg(full, b) ** 2) + 1e-12) for b in range(nb)])
    Ldb = 20 * np.log10(loud / loud.max())
    bass = np.array([np.mean(seg(lo_e, b)) for b in range(nb)]); bass /= np.percentile(bass, 90) + 1e-9
    Sl = S.reshape(nb, 16).copy(); Sl[Ldb < -32] = 0
    Sa = Sl.copy()
    for b in range(nb):
        v = Sl[b]; nv = np.linalg.norm(v)
        if nv < 1e-6: continue
        sims = [c for c in range(max(0, b - 8), min(nb, b + 9)) if c != b and np.linalg.norm(Sl[c]) > 1e-6
                and v @ Sl[c] / (nv * np.linalg.norm(Sl[c])) >= .8]
        if sims: Sa[b] = .5 * v + .5 * np.mean(Sl[sims], axis=0)
    drum = (Mn + Hn).reshape(nb, 16).mean(1); rk = np.argsort(np.argsort(drum)) / max(1, nb - 1)
    I = .5 * np.clip((Ldb + 12) / 10, 0, 1) + .5 * rk
    I = np.convolve(np.r_[I[0], I, I[-1]], [.25, .5, .25], 'valid')
    hb = hen.reshape(nb, 16).mean(1)
    Sa = Sa.reshape(-1); Sa[t < .25] = 0
    return dict(sid=sid, title=title, T=T, st=st, d0=d0, k=k, n=n, nb=nb, t=t, Kn=Kn, Mn=Mn, Hn=Hn, Ln=Ln, S=Sa, pit=pit, pconf=pconf,
                hen=hen / (np.percentile(hen, 95) + 1e-9), I=I, Ldb=Ldb, bass=bass, hb=hb / (np.percentile(hb, 95) + 1e-9),
                bpm=f['bpm'], dur=f['dur'], onset=f['mi'] + .6 * f['hi'])


def weights(d, q):
    iv = [4 * q, 2 * q, q, q / 2, q / 4]
    full, half = [(.5, .26), (.27, .15), (.16, .08), (0, 0)][d]
    w = [1 if v >= full else (.45 if v >= half else 0) for v in iv]
    if d == 3 and q < .36: w[4] = .8
    return w


def run_limit(d, dt):
    if d == 0: return 1 if dt < .2 else 3 if dt < .45 else 8 if dt < .7 else 99
    if d == 1: return 2 if dt < .2 else 4 if dt < .3 else 6 if dt < .45 else 99
    if d == 2: return 3 if dt < .1 else 5 if dt < .15 else 99
    return 9 if dt < .1 else 99


def select(P, d, q, st, target_n, excl):
    n = len(P); lv = np.array([level_of(j % 16) for j in range(n)]); w = weights(d, q)
    p = P * np.array([w[l] for l in lv]); p[excl] = 0
    fine = [l for l in range(5) if 0 < w[l] < 1]; gf = G[max(l for l in range(5) if w[l] > 0)]

    def constrain(sel):
        sel = sel.copy()
        if d <= 1:                         # off-grid notes only next to an on-grid neighbour
            for j in np.nonzero(sel)[0]:
                if lv[j] in fine:
                    g = G[lv[j]]
                    if not ((j - g >= 0 and sel[j - g]) or (j + g < n and sel[j + g])): sel[j] = False
        for g in (gf, 2 * gf, 4 * gf):
            lim = run_limit(d, g * st)
            if lim >= 99: continue
            for off in range(g):
                j = off
                while j < n:
                    if not sel[j]: j += g; continue
                    e = j
                    while e + g < n and sel[e + g]: e += g
                    idx = list(range(j, e + 1, g))
                    while len(idx) > lim:
                        cand = idx[1:-1] or idx[1:]
                        x = min(cand, key=lambda i: (-lv[i], p[i]))
                        sel[x] = False
                        a, b = [i for i in idx if i < x], [i for i in idx if i > x]
                        idx = a if len(a) >= len(b) else b
                        if len(a) > lim and len(b) > lim: idx = a   # other half handled by later passes
                    j = e + g
        return sel
    lo, hi = 0., float(p.max()) + 1e-6
    for _ in range(28):
        mid = (lo + hi) / 2
        if constrain(p >= mid).sum() > target_n: lo = mid
        else: hi = mid
    sel = constrain((p >= hi) & (p > .12))
    for _ in range(3): sel = constrain(sel)
    return np.nonzero(sel)[0]


# 翼（左右レーン）がひらく区間＝サビ。小節番号 [開始, 終了)
WINGS = {'s1': [(33, 49), (53, 69)], 's2': [(8, 16), (24, 32), (40, 48)], 's3': [(8, 16), (24, 28), (40, 48)],
         's4': [(8, 16), (56, 64), (72, 88)], 's5': [(8, 16), (49, 57), (83, 99)]}
# 8小節のまとまりが途中でずれる曲：まとまりが始まる小節
PHRASE = {'s3': [0], 's5': [0, 49, 65, 68, 83, 91, 99]}
def phrase(X):
    """小節ごとに、8小節のまとまりの中の何小節目か"""
    a = PHRASE.get(X['sid'])
    return np.array([(b - max(x for x in a if x <= b)) % 8 if a else (b - X['k']) % 8 for b in range(X['nb'])])


def fx_plan(X, d, budget=0):
    """Wing lanes: only inside the choruses. Holds alternate sides (the free hand plays the BT lanes); double taps mark phrase heads."""
    holds, taps = [], []; side = 4
    def hold(j, ln):
        nonlocal side
        holds.append((j, ln, side)); side = 9 - side
    for m, (a, b) in enumerate(WINGS[X['sid']]):
        side = 5 if m % 2 else 4; final = m == len(WINGS[X['sid']]) - 1      # each chorus starts on the other side; the last one gets two-bar holds
        for i in range(b - a):
            j = (a + i) * 16; last = i == b - a - 1
            if final and d >= 2 and i % 4 in (1, 2):
                if i % 4 == 1: hold(j, 28)
                continue
            if d == 0:
                if i % 2 == 0: hold(j, 12)
            elif d == 1:
                if i % 4 == 0: taps.append(j)
                elif last: hold(j, 8); taps.append(j + 12)
                else: hold(j, 12)
            else:
                if i % 4 == 0: taps.append(j); hold(j + 4, 8 if d == 2 else 10)
                elif i % 4 == 3: hold(j, 8); taps.append(j + 12)
                elif d == 3 and i % 4 == 2: hold(j, 6); hold(j + 8, 6)
                else: hold(j, 12)
    return holds, taps


def space_plan(X, d, taps):
    """Space bar hits outside the choruses: phrase heads and the strong bar heads, like a scratch between key patterns."""
    out = list(taps); nb = X['n'] // 16; first = next((b for b in range(nb) if X['I'][b] > .2), 0)
    for b in range(nb):
        if any(a - (0 if d else 1) <= b < e for a, e in WINGS[X['sid']]) or b < first or X['I'][b] < .2: continue
        r = b % 8; hot = X['I'][b] >= .55
        if d == 0: ok = r == 0
        elif d == 1: ok = r in (0, 4)
        elif d == 2: ok = r in (0, 4) or (hot and r in (2, 6))
        else: ok = r % 2 == 0 or (hot and r == 7)
        if ok: out.append(b * 16)
        if d >= 2 and hot and r == 7: out.append(b * 16 + 8)
        if d == 3 and hot and r in (3, 7): out.append(b * 16 + 12)
    return sorted(set(j for j in out if 0 <= j < X['n']))


def under(fxholds, j, pad=1):
    """side of the wing hold covering slot j, or None"""
    for s_, ln, side in fxholds:
        if s_ - pad <= j <= s_ + ln: return side
    return None


TEMPL = {
    'up': [[0, 1, 2, 3]], 'down': [[3, 2, 1, 0]],
    'flat': [[1, 2], [0, 3], [0, 2], [1, 3], [0, 2, 1, 3], [3, 1, 2, 0], [1, 0, 2, 3], [2, 3, 1, 0],
             [0, 1, 2, 3, 2, 1], [3, 2, 1, 0, 1, 2], [0, 2, 1, 3, 2, 0, 3, 1]],
}


def assign(X, d, slots, holdlen, chord, fxholds, rng):
    """Returns note list [(slot, lane, lenslots)] for BT lanes."""
    t, st, q = X['t'], X['st'], X['T']
    mingap = [0, .30, .24, .15][d]
    rel = X['Ln'] >= .3
    lanes = {}
    # ---- melodic contour -> lane (pitch rank inside a 4-bar window)
    relslots = [j for j in slots if rel[j]]
    praw = {}
    for j in relslots:
        w = [X['pit'][i] for i in relslots if abs(i - j) <= 32]
        if len(w) >= 4 and np.percentile(w, 90) - np.percentile(w, 10) >= .12:
            rk = (np.sum(np.array(w) < X['pit'][j]) + .5 * np.sum(np.array(w) == X['pit'][j])) / len(w)
            praw[j] = min(3, int(rk * 4))
    prev = 1; flip = 0; walk = 1
    for i, j in enumerate(slots):
        if j in praw: ln = praw[j]
        else:
            kick = X['Kn'][j] >= max(X['Mn'][j], .35); snare = X['Mn'][j] > .45 and X['Hn'][j] > .4
            par = phrase(X)[j // 16] // 4
            if kick and not snare: ln = (1 - par) if d <= 1 else (1 if flip % 3 else 0)
            elif snare: ln = (2 + par) if d <= 1 else (2 if flip % 3 else 3)
            elif d <= 1:                       # slow walk across the lanes
                ln = prev + walk
                if not 0 <= ln <= 3: walk = -walk; ln = prev + 2 * walk if 0 <= prev + 2 * walk <= 3 else prev + walk
            else: ln = [1, 2, 0, 3][flip % 4]
            flip += 1
        dt = (j - slots[i - 1]) * st if i else 9
        if d == 0 and dt < 2 * q and abs(ln - prev) > 1: ln = prev + (1 if ln > prev else -1)
        if d == 1 and dt < q and abs(ln - prev) > 2: ln = prev + (2 if ln > prev else -2)
        lanes[j] = ln; prev = ln
    # ---- streams (fast runs): stairs / trills / zigzags following the contour
    if d >= 2:
        i = 0
        while i < len(slots):
            e = i
            while e + 1 < len(slots) and (slots[e + 1] - slots[e]) * st <= .2: e += 1
            if e - i + 1 >= 3:
                run = slots[i:e + 1]
                for c in range(0, len(run), 8):
                    part = run[c:c + 8]
                    pr = [(x, X['pit'][j]) for x, j in enumerate(part) if rel[j]]
                    shape = 'flat'
                    if len(pr) >= max(3, .6 * len(part)):
                        sl = np.polyfit([a for a, _ in pr], [b for _, b in pr], 1)[0] * len(part)
                        if sl >= .22: shape = 'up'
                        elif sl <= -.22: shape = 'down'
                    tp = TEMPL[shape][rng.integers(len(TEMPL[shape]))]
                    before = lanes.get(slots[slots.index(part[0]) - 1]) if slots.index(part[0]) > 0 else None
                    rot = 0
                    if before is not None:
                        for r_ in range(len(tp)):
                            if tp[r_] != before and (tp[r_] < 2) != (before < 2): rot = r_; break
                    for x, j in enumerate(part): lanes[j] = tp[(x + rot) % len(tp)]
            i = e + 1
    # ---- playability pass: holds block a lane, FX holds reserve the near hand, no fast repeats
    out = []; last = [-9.] * 4; busy = [-9.] * 4; prevlane = None
    fxh = [(t[s], t[s] + ln * st, lane) for s, ln, lane in fxholds]
    for j in slots:
        tj = t[j]; want = [lanes[j]]
        if j in chord:
            a = want[0]; b = 3 - a
            want.append(b)
        allowed = {0, 1, 2, 3}
        for a, b, side in fxh:
            if a - .05 <= tj <= b + .05:
                if d <= 1: allowed &= ({2, 3} if side == 4 else {0, 1})
                else: allowed &= ({1, 2, 3} if side == 4 else {0, 1, 2})
        got = []
        for wl in want:
            def ok(l): return l in allowed and l not in got and tj >= busy[l] and (tj - last[l] >= mingap - 1e-6 or tj - last[l] > 8)
            if not ok(wl):
                c = [l for l in range(4) if ok(l)]
                if not c: c = [l for l in range(4) if l in allowed and l not in got and tj >= busy[l] and tj - last[l] > st * 1.5]
                if not c: continue
                wl = min(c, key=lambda l: (abs(l - wl), (prevlane is not None and (l < 2) == (prevlane < 2))))
            got.append(wl)
        for x, l in enumerate(got):
            ln = holdlen.get(j, 0) if x == 0 else 0
            out.append((j, l, ln)); last[l] = tj + ln * st; busy[l] = tj + ln * st + (.12 if ln else 0)
        if got: prevlane = got[0]
    return out


def build(X, d, rng):
    t, st, q, n = X['t'], X['st'], X['T'], X['n']
    act = np.nonzero(X['S'] > .2)[0]; span = t[act[-1]] - t[act[0]]
    tgt = min(TARGET[d], [9, 9, .5, .72][d] * 4 / q) * span
    fxholds, fxtaps = fx_plan(X, d)
    fxtaps = space_plan(X, d, fxtaps)
    bar = np.arange(n) // 16
    S = X['S'] if d < 3 else np.maximum(X['S'], .6 * X['Hn'] * (X['I'][bar] >= .6))
    bonus = np.array([[1.25, 1.15, 1.08, 1, 1][level_of(j % 16)] for j in range(n)])
    P = S * (.55 + .45 * X['I'][bar]) * bonus
    excl = np.zeros(n, bool)
    if d <= 1: excl[fxtaps] = True                # beginners never press space together with a key
    if d == 3:                                 # one hand is busy with the wing: no 16ths under a wing hold
        for j in range(n):
            if level_of(j % 16) == 4 and under(fxholds, j): excl[j] = True
    nfx = len(fxholds) + len(fxtaps)
    want = (tgt - nfx) / (1 + [0, 0, .05, .1][d])
    for _ in range(4):
        slots = list(select(P, d, q, st, max(10, want), excl))
        holdlen = {}                               # long notes where the same pitch really sustains
        restslots = 4 if (d <= 1 and q < .45) else 2
        for i, a in enumerate(slots):
            b = slots[i + 1] if i + 1 < len(slots) else min(n - 1, a + 40)
            gap = b - a
            if gap < 8 or X['Ln'][a] < .4 or X['hen'][a] < .25 or X['pconf'][a] < 4: continue
            mid = slice(a + 1, b - 1)
            same = np.abs(X['pit'][mid] - X['pit'][a]) < .06
            if same.mean() < .65 or X['hen'][mid].mean() < .55 * X['hen'][a]: continue
            end = a + 1 + int(np.nonzero(same)[0][-1]) + 1
            ln = min(end - a, gap - restslots, 32)
            if any(under(fxholds, x) for x in range(a, a + ln + 2)): continue
            if ln >= 4 and ln * st >= .4: holdlen[a] = ln
        chord = set()                              # two-note chords on the big accents
        fxset = set(fxtaps)
        if d >= 2:
            perbar = collections.Counter(); sset = set(slots); cap = 1 if d == 2 else 2
            for j in sorted(slots, key=lambda j: -X['S'][j]):
                b = j // 16; lv = level_of(j % 16)
                if X['I'][b] < .62 or perbar[b] >= cap or j in holdlen or lv > (2 if d == 2 else 3): continue
                if not (X['Mn'][j] > .55 and (X['Kn'][j] > .5 or X['Hn'][j] > .6)) and not (lv == 0 and X['S'][j] > .7): continue
                if d == 2 and ((j - 1 in sset) or (j + 1 in sset)): continue
                if j in fxset or under(fxholds, j): continue
                chord.add(j); perbar[b] += 1
        bt = assign(X, d, slots, holdlen, chord, fxholds, rng)
        total = len(bt) + nfx
        if abs(total - tgt) <= .04 * tgt: break
        want *= (tgt - nfx) / max(1, total - nfx)
    notes = [dict(t=float(t[j]), lane=int(l), len=float(ln * st)) for j, l, ln in bt]
    for s_, ln, lane in fxholds: notes.append(dict(t=float(t[s_]), lane=lane, len=float(ln * st)))
    for j in fxtaps: notes.append(dict(t=float(t[j]), lane=6, len=0.))
    notes = [x for x in notes if x['t'] >= .2]
    notes.sort(key=lambda x: (x['t'], x['lane']))
    return notes


def wing_times(X):
    return [[round(float(X['t'][a * 16]), 4), round(float(X['t'][min(X['n'] - 1, b * 16)]), 4)] for a, b in WINGS[X['sid']]]


def stats(notes):
    ts = np.array([x['t'] for x in notes]); span = max(20, ts[-1] - ts[0]); avg = len(notes) / span
    peak = max(np.sum((ts >= a) & (ts < a + 4)) for a in np.arange(ts[0], ts[-1], 1.)) / 4
    return avg, peak, int(np.clip(round(1 + .8 * avg + .7 * peak), 1, 14))


def lint(notes, d, X):
    """Playability + sync checks; returns list of problem strings."""
    bad = []; bylane = collections.defaultdict(list)
    for x in notes: bylane[x['lane']].append(x)
    for l, v in bylane.items():
        for a, b in zip(v, v[1:]):
            if b['t'] < a['t'] + a['len'] + (.1 if a['len'] else 0) - 1e-6: bad.append(f'overlap lane{l} @{b["t"]:.2f}')
            if l < 4 and b['t'] - a['t'] - a['len'] < [0, .3, .24, .15][d] - 1e-6 and b['t'] - a['t'] < 8: bad.append(f'jack lane{l} @{b["t"]:.2f}')
    if any(x['lane'] in (4, 5) and x['len'] == 0 for x in notes): bad.append('short wing note')
    sim = collections.Counter(round(x['t'], 4) for x in notes if x['lane'] < 4)
    if max(sim.values()) > 2: bad.append('3+ chord')
    g = (np.array([x['t'] for x in notes]) - X['d0']) / (X['st'] / 2)
    if np.abs(g - np.round(g)).max() > 1e-3: bad.append('off grid')
    if notes[-1]['t'] + notes[-1]['len'] > X['dur'] - .05: bad.append('past end')
    return bad


def lag_test(notes, X):
    o = np.convolve(X['onset'], np.hanning(7) / np.hanning(7).sum(), 'same')
    ts = np.unique(np.round([x['t'] * 1000 for x in notes]).astype(int)); ts = ts[(ts > 80) & (ts < len(o) - 80)]
    sc = [o[ts + l].sum() for l in range(-60, 61)]; best = int(np.argmax(sc)) - 60
    return best, sc[60] / (np.mean(sc) + 1e-9)


if __name__ == '__main__':
    meta = {}
    for sid in (sys.argv[1:] or list(SONGS)):
        X = prep(sid); meta[sid] = dict(title=X['title'], bpm=round(X['bpm'], 3), ofs=round(X['d0'], 4), dur=round(X['dur'], 2), levels=[], notes=[])
        pickle.dump(X, open(A + sid + '.X.pkl', 'wb'))
        for d in range(4):
            rng = np.random.default_rng(abs(hash((sid, d))) % 2**32 if False else int(sid[1]) * 100 + d)
            notes = build(X, d, rng); avg, peak, lv = stats(notes); bad = lint(notes, d, X); lag, contrast = lag_test(notes, X)
            for x in notes: x['t'] = round(x['t'], 4); x['len'] = round(x['len'], 4)
            json.dump(dict(title=X['title'], difficulty=DN[d], bpm=round(X['bpm'], 3), ofs=round(X['d0'], 4), level=lv, wings=wing_times(X), notes=notes),
                      open(f'{OUT}{sid}_{d}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
            meta[sid]['levels'].append(lv); meta[sid]['notes'].append(len(notes))
            c = collections.Counter(x['lane'] for x in notes)
            print(f"{sid} {DN[d]:6s} n={len(notes):4d} nps={avg:.2f} peak={peak:.1f} Lv{lv:2d} holds={sum(1 for x in notes if x['len']>0):3d} "
                  f"wing={c[4]+c[5]:3d} space={c[6]:3d} lanes={[c[i] for i in range(4)]} lag={lag:+d}ms contrast={contrast:.2f} {'OK' if not bad else bad[:4]}")
    json.dump(meta, open(A + 'meta.json', 'w'), ensure_ascii=False)
