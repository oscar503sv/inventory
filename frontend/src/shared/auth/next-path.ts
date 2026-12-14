export const LOGIN_PATH = '/login';

export function safeNextPath(value: string | null): string | null {
  if (!value?.startsWith('/') || value.startsWith('//') || /[\\\s]/u.test(value)) return null;

  try {
    const destination = new URL(value, window.location.origin);
    const pathname = decodeURIComponent(destination.pathname);
    if (
      destination.origin !== window.location.origin ||
      !pathname.startsWith('/') ||
      pathname.startsWith('//') ||
      pathname.startsWith('/\\') ||
      /^\/login\/*$/i.test(pathname)
    ) {
      return null;
    }
    return destination.pathname + destination.search + destination.hash;
  } catch {
    return null;
  }
}
