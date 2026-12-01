#!/usr/bin/env python3
"""Summarise spike run JSONs against the ADR-15 go criteria. Usage: summarize.py MANIFEST RUN.json [RUN.json ...]"""
import json, sys
man = {p["id"]: p for p in json.load(open(sys.argv[1]))["photos"]}
for path in sys.argv[2:]:
    run = json.load(open(path)); print(f'\n## {path}  engine={run["engine"]} rawg={run["rawg"]} load={run["model_load_s"]}s peakRSS={run["peak_rss_mb"]}MB')
    for mode in (["rawg"] if run["rawg"] else ["strict", "lenient"]):
        tot = {"front": [0, 0], "spine": [0, 0]}; cor = wrong = pok = ptot = ccor = cwrong = 0; by_kind = {}
        for ph in run["photos"]:
            gt = {g["title"]: g for g in man[ph["id"]]["games"]}
            for t, hit in ph["per_game"].items():
                k = gt[t]["kind"]; tot[k][1] += 1; tot[k][0] += int(hit[mode])
                b = by_kind.setdefault(ph["kind"], [0, 0]); b[1] += 1; b[0] += int(hit[mode])
            n = len(ph["candidates"]); c = ph["correct"][mode]; cor += c; wrong += n - c
            if man[ph["id"]].get("complete"): ccor += c; cwrong += n - c
            if mode != "rawg": pok += ph["platform_ok"]; ptot += ph["platform_total"]
        f, s = tot["front"], tot["spine"]
        print(f'[{mode}] recall fronts {f[0]}/{f[1]} = {100*f[0]/max(f[1],1):.0f}%   spines {s[0]}/{s[1]} = {100*s[0]/max(s[1],1):.0f}%   '
              f'candidates correct {cor}, wrong {wrong} -> {wrong/max(cor,1):.1f} wrong per correct (fully-labelled photos only: {cwrong}/{ccor} = {cwrong/max(ccor,1):.1f})   platform hint {pok}/{ptot}')
        per = {}   # macro average: every photo weighs the same, so one 72-spine shelf cannot carry the result
        for ph in run["photos"]:
            gt = {g["title"]: g for g in man[ph["id"]]["games"]}
            for k in ("front", "spine"):
                hs = [hit[mode] for t, hit in ph["per_game"].items() if gt[t]["kind"] == k]
                if hs: per.setdefault(k, []).append(sum(hs) / len(hs))
        print("   macro (mean of per-photo recall):", {k: f"{100*sum(v)/len(v):.0f}% over {len(v)} photos" for k, v in per.items()})
        print("   per photo:", " ".join(f'{ph["id"]}={sum(h[mode] for h in ph["per_game"].values())}/{len(ph["gt"])}' for ph in run["photos"]))
    secs = [(p["id"], p["mp"], p["seconds"]) for p in run["photos"]]
    print("   seconds:", ", ".join(f"{i}={s}s({m}MP)" for i, m, s in secs))
