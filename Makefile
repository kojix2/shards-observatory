PORT ?= 8731
.PHONY: serve test wasm test-web
serve:
	python3 -m http.server $(PORT) --bind 127.0.0.1 --directory web

wasm:
	python3 build.py --wasm

test-web:
	node --experimental-wasm-exnref test-wasm.mjs web/engine.wasm
	node --experimental-wasm-exnref test-audit.mjs

.build/engine: engine.cr build.py
	python3 build.py

test: .build/engine
	python3 test.py
	node --experimental-wasm-exnref test-wasm.mjs web/engine.wasm --compare
	node --experimental-wasm-exnref test-audit.mjs
