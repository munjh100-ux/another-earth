"""이미 만든 그림의 색인을 해시 키에서 형질 문자열 키로 옮긴다 (그림 파일은 그대로 둔다)."""
import sys, json, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from creature_prompt import key_of, sig_of
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "generated"
src = json.loads((ROOT / sys.argv[1]).read_text(encoding="utf-8"))["species"]
src = [sp for sp in src if sp["level"] >= 2 and sp["peak"] >= 20]   # gen_creatures.py의 기본 필터와 같다
old = json.loads((OUT / "index.json").read_text(encoding="utf-8"))
new = {}
for sp in src:
    k = key_of(sp)
    if k in old:
        new[sig_of(sp)] = {"file": f"{k}.png", "kind": old[k]["kind"], "prompt": old[k]["prompt"]}
(OUT / "index.json").write_text(json.dumps(new, ensure_ascii=False, indent=2), encoding="utf-8")
print("old", len(old), "new", len(new))
