export function getImageUrl(path: string | undefined | null): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  if (path.startsWith('/uploads')) {
    return path;
  } else if (path.startsWith('uploads/')) {
    return `/${path}`;
  } else {
    return path.startsWith('/') ? `/uploads${path}` : `/uploads/${path}`;
  }
}
