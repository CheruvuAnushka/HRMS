export function getImageUrl(path: string | undefined | null): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  // Assuming the backend serves uploads at the root or under a specific route,
  // returning the path directly is often standard if the proxy is setup correctly.
  return path.startsWith('/') ? path : `/${path}`;
}
