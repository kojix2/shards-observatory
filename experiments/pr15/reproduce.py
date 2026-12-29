"""Compare native observations with the 72 rows checked in Check.lean."""
import itertools
import json
import subprocess
import os
import shutil
import tempfile
from pathlib import Path

here = Path(__file__).resolve().parent
v = "1.0.0"
beta = "2.0.0.beta"
catalogs = {"stableOnly": [v], "betaOnly": [beta], "both": [v, beta]}
reqs = {"broad": ">= 1.0.0", "stableReq": "= 1.0.0", "betaReq": "= 2.0.0.beta"}
results = {v: "stable", beta: "beta", None: "failure"}


def run(exe, spec):
    payload = dict(source=json.dumps(spec), command="install", dev=False)
    data = json.loads(subprocess.run([exe], input=json.dumps(payload), text=True,
                                     timeout=5, capture_output=True, check=True).stdout)
    if "error" in data:
        assert data["events"][-1]["kind"] == "conflict" and data["events"][-1]["target"] == -1
        return "failure"
    assert data["events"][-1]["kind"] == "final"
    order = data["order"]
    assert len(order) == 2 and [item["name"] for item in order].count("b") == 1
    chosen = {item["name"]: item["version"] for item in order}
    assert chosen["a"] == v
    return results[chosen["b"]]


def oracle(available, root, child):
    # A is always required, with exactly one release. All valid assignments
    # of B can therefore be checked without a search heuristic.
    rules = {root, child}
    allowed = []
    for version in available:
        if version == beta and "betaReq" not in rules:
            continue
        if "stableReq" in rules and version != v:
            continue
        if "betaReq" in rules and version != beta:
            continue
        allowed.append(version)
    assert len(allowed) <= 1
    return results[allowed[0] if allowed else None]


def build_patched(work):
    shutil.copytree(".build/molinillo", work / "molinillo")
    # Adapt only the hunk context to the snapshot hook in build.py.
    diff = (here / "pr15.diff").read_text()
    diff = diff.replace("@@ -706,7 +705,10", "@@ -706,8 +705,11").replace(
        "           new_requirements = requirements.dup",
        '           snapshot("filter")\n           new_requirements = requirements.dup',
    )
    source = work / "molinillo/src/molinillo/resolution.cr"
    subprocess.run(["patch", "-F", "0", source], input=diff, text=True, check=True)
    env = os.environ.copy()
    stdlib = subprocess.check_output(["crystal", "env", "CRYSTAL_PATH"], text=True).strip()
    env["CRYSTAL_PATH"] = f"{work}/molinillo/src:.build/shards/src:{stdlib}"
    env["CRYSTAL_CACHE_DIR"] = str(work / "cache")
    exe = work / "pr15"
    subprocess.run(["crystal", "build", "engine.cr", "-o", exe], env=env, check=True)
    return exe


def check(patched):
    observed = []
    domain = itertools.product(["ab", "ba"], catalogs, reqs, ["absent", *reqs])
    for order, cat, root, child in domain:
        deps = {n: v if n == "a" else reqs[root] for n in order}
        edges = {} if child == "absent" else {"b": reqs[child]}
        spec = dict(dependencies=deps, catalog={"a": {v: edges}, "b": {n: {} for n in catalogs[cat]}})
        ref = oracle(catalogs[cat], root, child)
        old, patch = [run(exe, spec) for exe in [".build/engine", patched]]
        observed.append(f"  ((.{order}, .{cat}, .{root}, .{child}), .{old}, .{patch})")
        if ref != old or ref != patch:
            print(order, cat, root, child, "expected:", ref, "0.2.2:", old, "with patch:", patch)
    proof = (here / "Check.lean").read_text()
    table = proof.split("def observations : List (Input × Result × Result) := [\n", 1)[1].split("\n]", 1)[0]
    if len(observed) != 72 or table != ",\n".join(observed):
        raise RuntimeError("Native observations differ from Check.lean")
    print("All 72 native observation pairs match Check.lean.")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        check(build_patched(Path(work)))
