"""Build a native cross compiler with the Crystal Observatory WASM exception patch."""
import gzip
import hashlib
import os
from pathlib import Path
import shlex
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parent
BUILD = ROOT / ".build"
OBS = Path(os.getenv("OBSERVATORY_DIR", ROOT.parent.parent / "crystal-observatory")).resolve()
REV = "2d4fe29950dfde8e599ec6fd247dc0045d4d22fb"


def run(*cmd, **opts):
    subprocess.run(cmd, check=True, **opts)


def from_observatory(name):
    return subprocess.check_output(["git", "-C", OBS, "show", f"{REV}:{name}"])


def prepare():
    global OBS
    if not OBS.exists():
        OBS = BUILD / "repos/crystal-observatory"
        if not OBS.exists():
            run("git", "clone", "https://github.com/kojix2/crystal-observatory.git", OBS)
    for name in ("eh/libc++abi", "eh/libunwind", "libc", "libpcre2-8", "libclang_rt.builtins",
                 "libwasi-emulated-signal", "libwasi-emulated-getpid", "libwasi-emulated-mman",
                 "libwasi-emulated-process-clocks"):
        dest = BUILD / "lib" / (name + ".a")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(gzip.decompress(from_observatory(f"web/assets/compiler/lib/{name}.a.gz")))
    if (BUILD / "host").exists() and (BUILD / "host").stat().st_mtime > Path(__file__).stat().st_mtime:
        return
    archive = OBS / ".cache/downloads/crystal-browser.zip"
    if not archive.exists():
        archive = BUILD / "crystal-browser.zip"
        if not archive.exists():
            run("curl", "-fL", "https://codeload.github.com/crystal-lang/crystal/zip/refs/tags/1.22.0", "-o", archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != "342f6c3b69e614a10aac84785c0d03fec8c8bed30acad165d3b833132745ffb7":
        raise RuntimeError("Unexpected Crystal archive checksum")
    with zipfile.ZipFile(archive) as z:
        z.extractall(BUILD)
    src = BUILD / "crystal-1.22.0/src"
    run("patch", "-f", "-p1", "-d", src, input=from_observatory("patches/browser-port.patch"))
    host = BUILD / "browser-bitcode-compiler.cr"
    host.write_bytes(from_observatory("scripts/browser-bitcode-compiler.cr"))
    flags = shlex.split(subprocess.check_output(["llvm-config", "--cxxflags"], text=True))
    ext = src / "llvm/ext/llvm_ext.cc"
    run("c++", *flags, "-O2", "-c", ext, "-o", ext.with_suffix(".o"))
    env = dict(os.environ, CRYSTAL_PATH=str(src), CRYSTAL_CACHE_DIR=str(BUILD / "cache"))
    run("crystal", "build", host, "-Di_know_what_im_doing", "-Dwithout_playground", "-Dwithout_docs",
        "-Dwithout_interpreter", "-Dwithout_openssl", "--no-debug", "-o", BUILD / "host.new", env=env)
    (BUILD / "host.new").replace(BUILD / "host")


def compile_wasm(env):
    prepare()
    env["CRYSTAL_PATH"] = ".build/molinillo/src:.build/shards/src:.build/crystal-1.22.0/src"
    run(".build/host", "build", "engine.cr", "--target", "wasm32-unknown-wasi", "--cross-compile",
        "-Dwithout_mt", "--mattr=+exception-handling", "--emit", "llvm-bc", "--single-module",
        "--no-debug", "-o", ".build/engine.bc", env=env)
    run("llc", "-march=wasm32", "-mattr=+exception-handling", "-wasm-enable-eh",
        "-wasm-use-legacy-eh=false", "-exception-model=wasm", "-O2", "-filetype=obj",
        ".build/engine.bc", "-o", ".build/engine.o")
    run(os.getenv("WASM_LD", "wasm-ld"), "-L.build/lib/eh", "-L.build/lib", ".build/engine.o",
        ".build/wasm32-wasi-sysroot/lib/wasm32-wasi/libyaml.a", "-lpcre2-8", "-lc++abi",
        "-lunwind", "-lwasi-emulated-signal", "-lwasi-emulated-mman", "-lwasi-emulated-getpid",
        "-lwasi-emulated-process-clocks", "-lc", ".build/lib/libclang_rt.builtins.a",
        "--strip-all", "--max-memory=268435456", "-z", "stack-size=4194304", "-o", ".build/engine.wasm")
    # Crystal embeds source locations in diagnostic strings even with --no-debug.
    # Preserve their exact byte lengths and all Wasm data offsets.
    output = BUILD / "engine.wasm"
    prefix = os.fsencode(ROOT) + b"/"
    output.write_bytes(output.read_bytes().replace(prefix, b"/src/".ljust(len(prefix), b"/")))
    output.chmod(0o644)
    run("node", "--experimental-wasm-exnref", "test-wasm.mjs", str(output))
    output.replace(ROOT / "web/engine.wasm")
