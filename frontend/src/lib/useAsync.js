import { useCallback, useEffect, useRef, useState } from 'react';

/** Runs an async loader when deps change. Returns { data, error, loading, reload, setData }. */
export function useAsync(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const alive = useRef(true);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }));
    return loaderRef.current().then(
      (data) => alive.current && setState({ data, error: null, loading: false }),
      (error) => alive.current && setState((s) => ({ data: s.data, error, loading: false })),
    );
  }, []);

  useEffect(() => {
    alive.current = true;
    reload();
    return () => {
      alive.current = false;
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  const setData = useCallback((updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })), []);
  return { ...state, reload, setData };
}
