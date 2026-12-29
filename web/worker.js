import { execute } from './engine.js';

let compiled;
async function compileEngine() {
  const response = await fetch(new URL('./engine.wasm', import.meta.url));
  if (!response.ok) throw Error('engine.wasm の取得に失敗しました (' + response.status + ')');
  return WebAssembly.compile(await response.arrayBuffer());
}

self.onmessage = async ({ data }) => {
  try {
    compiled ??= await compileEngine();
    self.postMessage({ ready: true });
    self.postMessage({ result: await execute(compiled, data) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
