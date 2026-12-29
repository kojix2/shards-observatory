import { WASI, OpenFile, File, ConsoleStdout } from './vendor/browser_wasi_shim/index.js';

function sink() {
  const decoder = new TextDecoder();
  let output = '';
  return {
    fd: new ConsoleStdout((bytes) => {
      output += decoder.decode(bytes, { stream: true });
    }),
    read: () => output + decoder.decode(),
  };
}

// The guest owns mutable Crystal class variables. Only compiled code is shared.
export async function execute(module, input) {
  const stdout = sink();
  const stderr = sink();
  const wasi = new WASI(['engine'], ['TZ=UTC'], [new OpenFile(new File(input)), stdout.fd, stderr.fd], {
    debug: false,
  });
  const instance = await WebAssembly.instantiate(module, { wasi_snapshot_preview1: wasi.wasiImport });
  try {
    const exit = wasi.start(instance);
    if (exit !== 0) throw Error('終了コード ' + exit);
    return JSON.parse(stdout.read());
  } catch (error) {
    throw Error(stderr.read().trim() || error.message || 'Wasm exception', { cause: error });
  }
}
