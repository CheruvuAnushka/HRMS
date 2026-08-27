export const getImageUrl = (path: string | null | undefined): string => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const baseUrl = import.meta.env.VITE_API_URL || '';
  const cleanPath = path.replace(/\\/g, '/').startsWith('/') ? path.replace(/\\/g, '/').slice(1) : path.replace(/\\/g, '/');
  
  if (!cleanPath.startsWith('uploads/')) {
    return `${baseUrl}/uploads/${cleanPath}`;
  }
  return `${baseUrl}/${cleanPath}`;
};
