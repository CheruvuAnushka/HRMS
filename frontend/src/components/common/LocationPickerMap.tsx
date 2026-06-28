import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Circle, useMap, useMapEvents } from 'react-leaflet';
import { MapPin } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default Leaflet markers missing images in Vite/Webpack
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

interface LocationPickerMapProps {
  latitude?: number;
  longitude?: number;
  radius?: number; // in meters
  onChange: (lat: number, lng: number) => void;
}

// Component to handle map clicks
function MapEvents({ onChange }: { onChange: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onChange(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// Component to recenter map when lat/lng change from outside
function MapUpdater({ lat, lng }: { lat?: number; lng?: number }) {
  const map = useMap();
  useEffect(() => {
    if (lat !== undefined && lng !== undefined && !isNaN(lat) && !isNaN(lng)) {
      map.flyTo([lat, lng], map.getZoom());
    }
  }, [lat, lng, map]);
  return null;
}

export default function LocationPickerMap({ latitude, longitude, radius = 500, onChange }: LocationPickerMapProps) {
  const [loadingLoc, setLoadingLoc] = useState(false);

  // Default to a central global location if none provided
  const defaultCenter: [number, number] = [20.5937, 78.9629]; 
  
  const hasLocation = latitude !== undefined && longitude !== undefined && !isNaN(latitude) && !isNaN(longitude);
  const center: [number, number] = hasLocation ? [latitude, longitude] : defaultCenter;

  const handleCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser");
      return;
    }
    setLoadingLoc(true);
    const getPos = (highAccuracy: boolean) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          onChange(position.coords.latitude, position.coords.longitude);
          setLoadingLoc(false);
        },
        (error) => {
          if (highAccuracy) {
            console.warn("High accuracy geolocation failed, trying low accuracy fallback...", error);
            getPos(false);
          } else {
            console.error("Geolocation failed completely:", error);
            alert(`Failed to get location: ${error.message}. Please check your system/browser location permissions or click the map directly.`);
            setLoadingLoc(false);
          }
        },
        { enableHighAccuracy: highAccuracy, timeout: 10000, maximumAge: 0 }
      );
    };

    getPos(true);
  };

  return (
    <div className="w-full space-y-2">
      <div className="flex justify-between items-center mb-2">
        <label className="block text-sm font-medium text-text-primary">Office Location Map</label>
        <button
          type="button"
          onClick={handleCurrentLocation}
          disabled={loadingLoc}
          className="flex items-center text-xs px-3 py-1.5 bg-primary-50 text-primary-600 rounded-md hover:bg-primary-100 transition-colors disabled:opacity-50"
        >
          <MapPin className="w-3.5 h-3.5 mr-1" />
          {loadingLoc ? 'Locating...' : 'Use Current Location'}
        </button>
      </div>

      <div className="h-[250px] w-full rounded-lg overflow-hidden border border-border relative z-0">
        <MapContainer 
          center={center} 
          zoom={hasLocation ? 15 : 4} 
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapEvents onChange={onChange} />
          <MapUpdater lat={latitude} lng={longitude} />
          
          {hasLocation && (
            <>
              <Marker position={[latitude, longitude]} />
              <Circle 
                center={[latitude, longitude]} 
                radius={radius} 
                pathOptions={{ color: '#4f46e5', fillColor: '#818cf8', fillOpacity: 0.3 }}
              />
            </>
          )}
        </MapContainer>
      </div>
      <p className="text-xs text-text-tertiary">Click anywhere on the map to place the office pin.</p>
    </div>
  );
}
