// Small history-based router (no extra package needed).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const RouterContext = createContext(null);

function readLocation() {
  return {
    path: window.location.pathname || '/',
    search: window.location.search,
    state: window.history.state?.usr ?? null,
  };
}

export function RouterProvider({ children }) {
  const [loc, setLoc] = useState(readLocation);

  useEffect(() => {
    const onPop = () => setLoc(readLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to, { replace = false, state = null } = {}) => {
    if (typeof to === 'number') {
      window.history.go(to);
      return;
    }
    const url = new URL(to, window.location.origin);
    const target = url.pathname + url.search;
    if (target === window.location.pathname + window.location.search && !state) return;
    window.history[replace ? 'replaceState' : 'pushState']({ usr: state }, '', target);
    setLoc(readLocation());
  }, []);

  const value = useMemo(() => ({
    ...loc,
    query: new URLSearchParams(loc.search),
    navigate,
  }), [loc, navigate]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export const useRouter = () => useContext(RouterContext);

/** "/plants/:id" + "/plants/p_1" -> { id: "p_1" } or null */
export function matchPath(pattern, path) {
  const a = pattern.split('/').filter(Boolean);
  const b = path.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

export function Link({ to, onClick, replace, children, ...rest }) {
  const { navigate } = useRouter();
  return (
    <a
      href={to}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || rest.target) return;
        e.preventDefault();
        navigate(to, { replace });
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

export function NavLink({ to, end = false, className, children, ...rest }) {
  const { path } = useRouter();
  const active = end ? path === to : path === to || path.startsWith(`${to}/`);
  return (
    <Link to={to} aria-current={active ? 'page' : undefined} className={typeof className === 'function' ? className(active) : className} {...rest}>
      {typeof children === 'function' ? children(active) : children}
    </Link>
  );
}
