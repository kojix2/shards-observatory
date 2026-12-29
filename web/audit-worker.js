import { audit } from './audit.js';
import { execute } from './engine.js';

self.onmessage = async ({ data: { recording, options } }) => {
  try {
    const response = await fetch(new URL('./engine.wasm', import.meta.url));
    if (!response.ok) throw Error('engine.wasm を読み込めません。');
    const wasm = await WebAssembly.compile(await response.arrayBuffer());
    const run = async (source) => {
      const bytes = new TextEncoder().encode(JSON.stringify({ ...options, source }));
      if (bytes.length > 32768) return { invalid: '再生成した入力が 32 KiB を超えました。' };
      try {
        return await execute(wasm, bytes);
      } catch (error) {
        return { invalid: error.message };
      }
    };
    const report = await audit(recording, options, run, (phase, n, total) => {
      self.postMessage({ progress: phase + '　' + n + ' / ' + total });
    });
    self.postMessage({ report });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
