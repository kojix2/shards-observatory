let worker;
let cancel;

export function solve(body) {
  cancel?.();
  const input = new TextEncoder().encode(body);
  if (input.length > 32768) throw Error('入力は32 KiBまでです。');
  worker ??= new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    let deadline = setTimeout(() => fail('WebAssembly の読み込みがタイムアウトしました。'), 60000);
    function finish() {
      clearTimeout(deadline);
      cancel = null;
    }
    function fail(message) {
      finish();
      worker.terminate();
      worker = null;
      reject(Error(message));
    }
    cancel = () => fail('中断しました。');
    worker.onerror = (event) => fail(event.message || 'Worker を起動できません。');
    worker.onmessage = ({ data }) => {
      if (data.ready) {
        clearTimeout(deadline);
        deadline = setTimeout(() => fail('実行が6秒を超えました。入力を小さくしてください。'), 6000);
      } else if (data.error) {
        fail(data.error);
      } else {
        finish();
        resolve(data.result);
      }
    };
    worker.postMessage(input, [input.buffer]);
  });
}
