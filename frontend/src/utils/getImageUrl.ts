export const getImageUrl = (path: string | null | undefined): string => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const baseUrl = import.meta.env.VITE_API_URL || '';
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  
  // If the path already has /uploads, we shouldn't duplicate it.
  // Wait, if path is "some_image.jpg", we might need to prepend /uploads/.
  // But let's check what the backend returns. The existing code uses src={`/uploads/${record.checkInImage}`}
  // Which implies checkInImage is just the filename.
  // So we should do: return `${baseUrl}/uploads/${cleanPath}` if it doesn't already have it.
  if (!cleanPath.startsWith('uploads/')) {
    return `${baseUrl}/uploads/${cleanPath}`;
  }
  return `${baseUrl}/${cleanPath}`;
};
