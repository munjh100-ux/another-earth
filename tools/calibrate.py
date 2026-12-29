"""실제 지구 기록에 맞춰 sim.js 파라미터를 찾는다 (베이지안 탐색, Optuna TPE).

사용:
  tools/.venv/Scripts/python.exe tools/calibrate.py --trials 40 --seeds 1000 1001
결과:
  data/calibration_best.json  (최적 파라미터와 손실 분해)
  params.js                   (브라우저가 읽는 파라미터 파일, 게임에 바로 반영)
"""
import argparse, json, subprocess, math, bisect, pathlib
import optuna

ROOT = pathlib.Path(__file__).resolve().parent.parent
REC = json.loads((ROOT / "data" / "earth_record.json").read_text(encoding="utf-8"))
FORMATION = REC["formation_Ma"]

# 탐색 범위. 기록과 직접 관계된 값만 고른다. 지성 기준·재해 빈도 같은 설계 값은 고정한다.
SPACE = {
    "START": ("int", 300, 1200),
    "THR": ("log", 0.004, 0.02),
    "SUN_BASE": ("float", -22, -16),
    "SUN_GAIN": ("float", 15, 25),
    "GHG_K": ("float", 10, 20),
    "WEATH_K": ("float", 9, 18),
    "VOLC_CO2": ("log", 0.01, 0.04),
    "O2_RELAX": ("log", 0.004, 0.03),
    "O2_MIC": ("float", 8, 30),
    "O2_PLANT": ("float", 15, 40),
    "O2_LAND": ("float", 30, 70),
    "SPEC_RATE": ("log", 0.5, 2.0),
}


def run_sim(params, seed):
    out = subprocess.run(
        ["node", str(ROOT / "tools" / "bridge.js"), json.dumps(params), str(seed)],
        capture_output=True, text=True, check=True, cwd=ROOT, encoding="utf-8")
    return json.loads(out.stdout)


def interp(xs, ys, x):
    """xs가 오름차순일 때 선형 보간. 범위 밖이면 None."""
    if not xs or x < xs[0] or x > xs[-1]:
        return None
    k = bisect.bisect_left(xs, x)
    if k == 0:
        return ys[0]
    x0, x1, y0, y1 = xs[k - 1], xs[k], ys[k - 1], ys[k]
    return y0 if x1 == x0 else y0 + (y1 - y0) * (x - x0) / (x1 - x0)


def loss_for(res):
    """기록과의 차이를 한 판에 대해 계산한다. 값이 작을수록 실제 지구와 가깝다."""
    parts = {}
    hist = res["history"]
    ts = [h["t"] for h in hist]
    o2 = [h["o2"] for h in hist]
    tc = [h["T"] for h in hist]
    # 1) 대기 산소: 상대 오차 제곱
    e = []
    for ma, ref in REC["O2_pct"]:
        v = interp(ts, o2, FORMATION - ma)
        v = 0.0 if v is None and FORMATION - ma < ts[0] else v
        if v is not None:
            e.append(((v - ref) / (ref + 1.0)) ** 2)
    parts["O2"] = sum(e) / max(1, len(e)) if e else 4.0
    # 2) 평균 기온: 10°C 단위 오차 제곱
    e = []
    for ma, ref in REC["T_C"]:
        v = interp(ts, tc, FORMATION - ma)
        if v is not None:
            e.append(((v - ref) / 10.0) ** 2)
    parts["T"] = sum(e) / max(1, len(e)) if e else 4.0
    # 3) 대멸종: 시점은 맞추지 않는다 (흥망은 우연히 생긴다). 실제 대멸종 횟수와의 차이만 본다.
    sim_mass = res["mass"]
    count_gap = abs(len(sim_mass) - len(REC["mass_extinctions_Ma"]))
    parts["mass"] = 0.5 * count_gap ** 2 / 4.0
    # 4) 생명의 주요 시점: 300 Myr 단위 오차 제곱 (없으면 벌점)
    f = res["first"]
    keymap = {"life": "life", "goe": "goe", "animal": "animal", "landplant": "landplant", "landanimal": "landanimal"}
    e = []
    for key, ma in REC["milestones_Ma"].items():
        if key not in keymap:
            continue
        v = f.get(keymap[key])
        if v is None:
            e.append(4.0)
        else:
            e.append(((v - (FORMATION - ma)) / 300.0) ** 2)
    parts["milestones"] = sum(e) / len(e) if e else 4.0
    total = parts["O2"] + 0.5 * parts["T"] + parts["mass"] + parts["milestones"]
    return total, parts


def objective_factory(seeds):
    def objective(trial):
        params = {}
        for name, (kind, lo, hi) in SPACE.items():
            if kind == "int":
                params[name] = trial.suggest_int(name, lo, hi)
            elif kind == "log":
                params[name] = trial.suggest_float(name, lo, hi, log=True)
            else:
                params[name] = trial.suggest_float(name, lo, hi)
        totals, detail = [], {}
        for sd in seeds:
            res = run_sim(params, sd)
            tot, parts = loss_for(res)
            totals.append(tot)
            for k, v in parts.items():
                detail.setdefault(k, []).append(v)
        for k, v in detail.items():
            trial.set_user_attr(k, sum(v) / len(v))
        return sum(totals) / len(totals)
    return objective


def write_params_js(params):
    body = json.dumps(params, ensure_ascii=False, indent=2)
    (ROOT / "params.js").write_text(
        "// 보정 도구(tools/calibrate.py)가 만든 파라미터. 직접 고치지 말고 다시 보정한다.\n"
        f"var SIM_PARAMS = {body};\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--trials", type=int, default=40)
    ap.add_argument("--seeds", type=int, nargs="+", default=[1000, 1001])
    ap.add_argument("--seed-rng", type=int, default=7)
    args = ap.parse_args()
    optuna.logging.set_verbosity(optuna.logging.WARNING)
    study = optuna.create_study(direction="minimize",
                                sampler=optuna.samplers.TPESampler(seed=args.seed_rng))
    study.optimize(objective_factory(args.seeds), n_trials=args.trials)
    best = study.best_trial
    params = dict(best.params)
    out = {
        "loss": best.value,
        "parts": {k: round(v, 4) for k, v in best.user_attrs.items()},
        "seeds": args.seeds,
        "trials": args.trials,
        "params": params,
    }
    (ROOT / "data" / "calibration_best.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    write_params_js(params)
    print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
