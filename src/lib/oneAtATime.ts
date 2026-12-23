/**
 * Wraps a job so two runs never overlap. Calls made while it is running share
 * one more run afterwards, so the last change always wins.
 */
export function oneAtATime<T>(job: () => Promise<T>): () => Promise<T> {
  let running: Promise<T> | null = null;
  let queued: Promise<T> | null = null;
  const start = () => {
    const run = job().finally(() => {
      if (running === run) running = null;
    });
    running = run;
    return run;
  };
  return () => {
    if (!running) return start();
    return (queued ??= running
      .catch(() => {})
      .then(() => {
        queued = null;
        return start();
      }));
  };
}
