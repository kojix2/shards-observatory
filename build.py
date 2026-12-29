"""Prepare pinned sources in a private build directory, then insert observation hooks."""
import argparse
import hashlib
import io
import os
from pathlib import Path
import subprocess
import tarfile
from toolchain import compile_wasm

ROOT = Path(__file__).resolve().parent
BUILD = ROOT / ".build"


def checkout(name, revision, default):
    repo = Path(os.getenv(name.upper() + "_DIR", default))
    if not repo.is_dir():
        repo = BUILD / "repos" / name
        if not repo.exists():
            project = "crystal-molinillo" if name == "molinillo" else name
            subprocess.run(["git", "clone", f"https://github.com/crystal-lang/{project}.git", repo], check=True)
    paths = ["src", "VERSION"] if name == "shards" else ["src"]
    data = subprocess.check_output(["git", "-C", repo, "archive", revision, *paths])
    with tarfile.open(fileobj=io.BytesIO(data)) as archive:
        archive.extractall(BUILD / name, filter="data")


def instrument(path, hooks):
    source = path.read_text()
    for anchor, replacement in hooks:
        if source.count(anchor) != 1:
            raise RuntimeError(f"Observation site missing or ambiguous: {anchor}")
        source = source.replace(anchor, replacement)
    path.write_text(source)


def build_yaml():
    archive = BUILD / "wasm32-wasi-sysroot.tar.gz"
    if not archive.exists():
        url = f"https://github.com/kojix2/wasm-libs/releases/download/v0.0.5/{archive.name}"
        subprocess.run(["curl", "-fL", "--retry", "2", url, "-o", archive.with_suffix(".part")], check=True)
        archive.with_suffix(".part").replace(archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != "8b123e2b7103e330c7d1743649aa0738b5ec05023a48ba609205bced7f9f2eb8":
        raise RuntimeError("Unexpected WASI sysroot checksum")
    with tarfile.open(archive) as bundle:
        bundle.extractall(BUILD, filter="data")
    sysroot = BUILD / "wasm32-wasi-sysroot"
    lib = sysroot / "lib/wasm32-wasi"
    yaml = BUILD / "libyaml"
    if not yaml.exists():
        subprocess.run(["git", "clone", "--depth=1", "--branch", "0.2.5",
                        "https://github.com/yaml/libyaml.git", yaml], check=True)
    commit = subprocess.check_output(["git", "-C", yaml, "rev-parse", "HEAD"], text=True).strip()
    if commit != "2c891fc7a770e8ba2fec34fc6b545c672beb37e6":
        raise RuntimeError("Unexpected libyaml revision")
    sources = sorted(src.relative_to(yaml) for src in (yaml / "src").glob("*.c"))
    subprocess.run(["clang", "--target=wasm32-wasip1", f"--sysroot={sysroot}", "-O2", "-c",
                    "-DYAML_VERSION_MAJOR=0", "-DYAML_VERSION_MINOR=2", "-DYAML_VERSION_PATCH=5",
                    '-DYAML_VERSION_STRING="0.2.5"', "-Iinclude", *sources], cwd=yaml, check=True)
    subprocess.run(["llvm-ar", "rcs", lib / "libyaml.a",
                    *(src.stem + ".o" for src in sources)], cwd=yaml, check=True)


def build(wasm):
    BUILD.mkdir(exist_ok=True)
    checkout("shards", "7db0af7a0b098f3da62c3b180ebf03a9be293d12", ROOT.parent.parent / "shards")
    checkout("molinillo", "9a7f2b14c2193fe0620d27d402c8a3d17d0d4239", ROOT.parent / "crystal-molinillo")
    instrument(BUILD / "shards/src/molinillo_solver.cr", [
        ("result =\n        Molinillo::Resolver", "Capture.inputs(deps, base)\n      result =\n        Molinillo::Resolver"),
    ])
    instrument(BUILD / "molinillo/src/molinillo/delegates/specification_provider.cr", [
        ("specification_provider.search_for(dependency)",
         'specification_provider.search_for(dependency).tap { |v| Capture.call("search_for", dependency.to_s, v.map(&.version.value)) }'),
        ("specification_provider.dependencies_for(specification)",
         'specification_provider.dependencies_for(specification).tap { |v| Capture.call("dependencies_for", specification.to_s, v.map(&.to_s)) }'),
        ("specification_provider.requirement_satisfied_by?(requirement, activated, spec)",
         'specification_provider.requirement_satisfied_by?(requirement, activated, spec).tap { |v| Capture.call("requirement_satisfied_by?", "#{requirement} ← #{spec.version}", [v.to_s]) }'),
        ("specification_provider.sort_dependencies(dependencies, activated, conflicts)",
         'specification_provider.sort_dependencies(dependencies, activated, conflicts).tap { |v| Capture.call("sort_dependencies", dependencies.join(", "), v.map(&.to_s)) }'),
    ])
    instrument(BUILD / "molinillo/src/molinillo/resolution.cr", [
        ("start_resolution\n\n        while", 'start_resolution\n        snapshot("start")\n\n        while'),
        ("          process_topmost_state\n", '          snapshot("try")\n          process_topmost_state\n'),
        ("        resolve_activated_specs\n", '        resolve_activated_specs.tap { snapshot("final") }\n'),
        ("        details_for_unwind = build_details_for_unwind",
         '        details_for_unwind = build_details_for_unwind\n        snapshot("conflict", details_for_unwind)\n        Capture.rewinding = true'),
        ("          filter_possibilities_after_unwind(details_for_unwind)",
         '          Capture.rewinding = false\n          filter_possibilities_after_unwind(details_for_unwind)\n          snapshot("rewind", details_for_unwind)'),
        ("          new_requirements = requirements.dup", '          snapshot("filter")\n          new_requirements = requirements.dup'),
        ("        push_state_for_requirements(requirements + nested_dependencies",
         '        snapshot("activate", extra: nested_dependencies)\n        push_state_for_requirements(requirements + nested_dependencies'),
    ])
    instrument(BUILD / "molinillo/src/molinillo/dependency_graph/log.cr", [
        ("    action.down(graph)", "    Capture.undo(action) if Capture.rewinding\n    action.down(graph)"),
    ])
    env = os.environ.copy()
    std = subprocess.check_output(["crystal", "env", "CRYSTAL_PATH"], text=True).strip()
    env["CRYSTAL_PATH"] = f".build/molinillo/src:.build/shards/src:{std}"
    env["CRYSTAL_CACHE_DIR"] = ".build/cache"
    if wasm:
        # CatalogResolver is the only package source in the browser.
        instrument(BUILD / "shards/src/resolvers/resolver.cr", [
            ('require "./*"', ''),
            ('[latest_version_for_ref(req)]', '[latest_version_for_ref(req)] of Version'),
            ('[latest_version_for_ref(nil)]', '[latest_version_for_ref(nil)] of Version'),
        ])
        solver = BUILD / "shards/src/molinillo_solver.cr"
        source = solver.read_text()
        start = source.index("    private def prefetch_local_caches")
        end = source.index("    private def add_lock(base, lock_index, deps", start)
        solver.write_text(source[:start] + "    private def prefetch_local_caches(deps)\n    end\n\n" + source[end:])
        build_yaml()
        compile_wasm(env)
    else:
        subprocess.run(["crystal", "build", "engine.cr", "-o", ".build/engine"], cwd=ROOT, env=env, check=True)


if __name__ == "__main__":
    os.chdir(ROOT)
    parser = argparse.ArgumentParser()
    parser.add_argument("--wasm", action="store_true")
    build(parser.parse_args().wasm)
