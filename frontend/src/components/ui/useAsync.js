import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * const { data, loading, error, reload, setData } = useAsync((signal) => axios.get('/api/clients', { signal }).then((r) => r.data), [query]);
 *
 * Runs `load` on mount and whenever `deps` change; keeps `loading`/`error` honest (a failed request
 * sets `error`, it never turns into an empty list). A late answer for old deps is ignored, and the
 * request is aborted on unmount. `reload()` re-runs it (loading goes true, `data` keeps its old
 * value meanwhile). Feed the result to <DataState>.
 */
export default function useAsync(load, deps = [], { initialData = null } = {}) {
  const [state, setState] = useState({ data: initialData, loading: true, error: null });
  const loadRef = useRef(load);
  loadRef.current = load;
  const run = useRef(0);
  const controller = useRef(null);

  const execute = useCallback(() => {
    run.current += 1;
    const mine = run.current;
    controller.current?.abort();
    controller.current = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    Promise.resolve()
      .then(() => loadRef.current(controller.current.signal))
      .then(
        (data) => { if (mine === run.current) setState({ data, loading: false, error: null }); },
        (error) => {
          if (mine !== run.current || error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError' || error?.name === 'AbortError') return;
          setState((s) => ({ ...s, loading: false, error }));
        },
      );
  }, []);

  useEffect(() => {
    execute();
    return () => { run.current += 1; controller.current?.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const setData = useCallback((next) => setState((s) => ({ ...s, data: typeof next === 'function' ? next(s.data) : next })), []);
  return { ...state, reload: execute, setData };
}
