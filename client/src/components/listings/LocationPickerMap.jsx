import { useEffect } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { LocateFixed } from 'lucide-react';
import Button from '../ui/Button';

// Correction classique de l'icône par défaut Leaflet avec Vite/Webpack
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const DEFAULT_CENTER = [5.359952, -4.008256]; // Abidjan par défaut

function RecenterMap({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.setView(position, 13);
    }
  }, [position, map]);
  return null;
}

function MapClickHandler({ onSelect }) {
  useMapEvents({
    click(e) {
      onSelect(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

/**
 * Carte interactive OpenStreetMap permettant à l'utilisateur de pointer la localisation d'un article.
 */
export default function LocationPickerMap({ latitude, longitude, onChange }) {
  const hasPosition =
    latitude !== null &&
    latitude !== '' &&
    longitude !== null &&
    longitude !== '' &&
    !Number.isNaN(Number(latitude)) &&
    !Number.isNaN(Number(longitude));

  const position = hasPosition ? [Number(latitude), Number(longitude)] : null;

  function handleUseMyLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange(
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6))
        );
      },
      () => {
        // Ignore silencieusement si l'utilisateur refuse la géolocalisation
      }
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-reuse-gray">
          Clique sur la carte pour placer le repère (optionnel)
        </span>
        <div className="flex items-center gap-2">
          {hasPosition && (
            <button
              type="button"
              onClick={() => onChange(null, null)}
              className="text-xs text-reuse-gray hover:text-reuse-black underline"
            >
              Effacer le point
            </button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={handleUseMyLocation}>
            <LocateFixed className="w-3.5 h-3.5" />
            Ma position GPS
          </Button>
        </div>
      </div>

      <div className="h-60 w-full rounded-2xl overflow-hidden border border-reuse-border z-0 relative">
        <MapContainer
          center={position || DEFAULT_CENTER}
          zoom={hasPosition ? 13 : 11}
          className="h-full w-full"
        >
          <TileLayer
            attribution="&copy; OpenStreetMap"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapClickHandler onSelect={onChange} />
          <RecenterMap position={position} />
          {position && <Marker position={position} />}
        </MapContainer>
      </div>

      {hasPosition && (
        <p className="text-xs text-reuse-gray">
          Coordonnées sélectionnées : {latitude}, {longitude}
        </p>
      )}
    </div>
  );
}
