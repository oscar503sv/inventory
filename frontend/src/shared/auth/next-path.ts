export const LOGIN_PATH = '/login';
const MAX_NEXT_LENGTH = 2048;

export function safeNextPath(value: string | null): string | null {
  if (
    !value?.startsWith('/') ||
    value.length > MAX_NEXT_LENGTH ||
    value.startsWith('//') ||
    /[\\\s]/u.test(value)
  )
    return null;

  try {
    const destination = new URL(value, window.location.origin);
    const pathname = decodeURIComponent(destination.pathname);
    if (
      destination.origin !== window.location.origin ||
      !pathname.startsWith('/') ||
      // Decoded control characters (%09, %0A) would hide a second slash from the checks above.
      hasControlCharacter(pathname) ||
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

function hasControlCharacter(value: string): boolean {
  return [...value].some((char) => {
    const code = char.charCodeAt(0);
    return code < 0x20 || code === 0x7f;
  });
}
