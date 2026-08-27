// Cache to prevent duplicate requests for the same coordinates
const geocodeCache = new Map<string, string>();

export async function getAddressFromCoordinates(lat: number, lng: number): Promise<string> {
  const cacheKey = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey)!;
  }

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (apiKey) {
    try {
      const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}`);
      const data = await res.json();
      
      if (data.results && data.results.length > 0) {
        const address = data.results[0].formatted_address;
        geocodeCache.set(cacheKey, address);
        return address;
      }
    } catch (error) {
      console.error('Google Maps Geocoding error:', error);
    }
  }

  // Fallback to OpenStreetMap (Nominatim) if Google API key is missing or failed
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`, {
      headers: {
        'Accept-Language': 'en'
      }
    });
    const data = await res.json();
    if (data && data.display_name) {
      const address = data.display_name;
      geocodeCache.set(cacheKey, address);
      return address;
    }
  } catch (error) {
    console.error('Nominatim Geocoding error:', error);
  }

  // Final fallback to coordinates if all APIs fail
  const fallback = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  geocodeCache.set(cacheKey, fallback);
  return fallback;
}
