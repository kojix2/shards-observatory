// The report and the UML replay share the same bounded worker and last result.
let cached;

export function requestAudit(recording, body, { progress, done, error }) {
  if (cached?.body === body) {
    done(cached.report);
    return () => {};
  }
  const { command, dev } = JSON.parse(body);
  let worker,
    timer,
    cancelled = false;
  function stop() {
    cancelled = true;
    clearTimeout(timer);
    worker?.terminate();
  }
  function fail(message) {
    if (cancelled) return;
    stop();
    error(message);
  }
  try {
    worker = new Worker(new URL('./audit-worker.js', import.meta.url), { type: 'module' });
    timer = setTimeout(() => fail('検証時間が30秒を超えました。入力を小さくしてください。'), 30000);
    worker.onerror = (e) => fail(e.message || 'ワーカーを起動できません。');
    worker.onmessage = ({ data }) => {
      if (cancelled) return;
      if (data.error) return fail(data.error);
      if (data.progress) return progress(data.progress);
      stop();
      cached = { body, report: data.report };
      done(data.report);
    };
    worker.postMessage({ recording, options: { command, dev } });
  } catch (e) {
    fail(e.message);
  }
  return stop;
}
