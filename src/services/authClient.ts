export interface AuthSessionState {
  authenticated: boolean;
  token: string;
  csrfToken: string;
  user: { id: string; username: string; role: string } | null;
}

let currentAuthState: AuthSessionState = {
  authenticated: false,
  token: '',
  csrfToken: '',
  user: null,
};

let pendingBootstrap: Promise<AuthSessionState> | null = null;
let fetchInstalled = false;
let nativeFetch: typeof window.fetch | null = null;

function getRawFetch(): typeof window.fetch {
  return nativeFetch || window.fetch.bind(window);
}

export async function ensureAuthSession(forceRefresh = false): Promise<AuthSessionState> {
  if (!forceRefresh && currentAuthState.authenticated && currentAuthState.token) {
    return currentAuthState;
  }
  if (!forceRefresh && pendingBootstrap) {
    return pendingBootstrap;
  }

  pendingBootstrap = (async () => {
    try {
      const res = await getRawFetch()('/api/auth/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.authenticated && data?.token) {
          currentAuthState = {
            authenticated: true,
            token: String(data.token),
            csrfToken: String(data.csrfToken || ''),
            user: data.user || null,
          };
          return currentAuthState;
        }
      }
    } catch {
      // Ignore network hiccup; API calls will retry if needed
    }
    return currentAuthState;
  })().finally(() => {
    pendingBootstrap = null;
  });

  return pendingBootstrap;
}

export function getAuthHeadersSync(): Record<string, string> {
  if (!currentAuthState.authenticated || !currentAuthState.token) return {};
  return {
    'X-Lorph-Session': currentAuthState.token,
    ...(currentAuthState.csrfToken ? { 'X-Lorph-CSRF': currentAuthState.csrfToken } : {}),
  };
}

function isSameOriginProtectedApi(input: RequestInfo | URL): boolean {
  try {
    const raw =
      typeof input === 'string'
        ? input
        : input instanceof URL
        ? input.toString()
        : input.url;
    if (raw.startsWith('/api/')) {
      return !raw.startsWith('/api/auth/') && raw !== '/api/health';
    }
    if (typeof window !== 'undefined') {
      const u = new URL(raw, window.location.origin);
      return (
        u.origin === window.location.origin &&
        u.pathname.startsWith('/api/') &&
        !u.pathname.startsWith('/api/auth/') &&
        u.pathname !== '/api/health'
      );
    }
  } catch {}
  return false;
}

export async function lorphFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const rawFetch = getRawFetch();
  if (!isSameOriginProtectedApi(input)) {
    return rawFetch(input, init);
  }

  await ensureAuthSession();

  const mergeAuth = (baseInit?: RequestInit): RequestInit => {
    const headers = new Headers(
      baseInit?.headers || (input instanceof Request ? input.headers : undefined)
    );
    if (currentAuthState.token && !headers.has('X-Lorph-Session')) {
      headers.set('X-Lorph-Session', currentAuthState.token);
    }
    if (currentAuthState.csrfToken && !headers.has('X-Lorph-CSRF')) {
      headers.set('X-Lorph-CSRF', currentAuthState.csrfToken);
    }
    return {
      ...baseInit,
      credentials: 'same-origin',
      headers,
    };
  };

  let response = await rawFetch(input, mergeAuth(init));
  if (response.status === 401) {
    await ensureAuthSession(true);
    if (currentAuthState.token) {
      response = await rawFetch(input, mergeAuth(init));
    }
  }
  return response;
}

export function installLorphAuthFetch(): void {
  if (typeof window === 'undefined' || fetchInstalled) return;
  fetchInstalled = true;

  try {
    const desc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (desc && !desc.writable && !desc.set && !desc.configurable) {
      // Host iframe shim defines a getter-only window.fetch; explicit callers use lorphFetch directly.
      return;
    }
    const bound = window.fetch.bind(window);
    if (desc && desc.configurable && !desc.writable && !desc.set) {
      Object.defineProperty(window, 'fetch', {
        value: lorphFetch,
        writable: true,
        configurable: true,
      });
      nativeFetch = bound;
      return;
    }
    nativeFetch = bound;
    window.fetch = lorphFetch;
  } catch {
    nativeFetch = null;
  }
}
