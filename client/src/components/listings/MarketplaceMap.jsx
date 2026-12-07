import { Link } from 'react-router-dom';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import { formatPrice } from '../../utils/itemLabels';

const DEFAULT_CENTER = [5.359952, -4.008256]; // Abidjan par défaut

/**
 * Affiche les annonces géolocalisées sur une carte interactive OpenStreetMap.
 */
export default function MarketplaceMap({ items = [], userLocation = null }) {
  const geoItems = items.filter(
    (item) => item.latitude !== null && item.longitude !== null
  );

  const center = userLocation
    ? [userLocation.lat, userLocation.lng]
    : geoItems.length > 0
      ? [Number(geoItems[0].latitude), Number(geoItems[0].longitude)]
      : DEFAULT_CENTER;

  return (
    <div className="space-y-2">
      <div className="h-[520px] w-full rounded-3xl overflow-hidden border border-reuse-border shadow-card relative z-0">
        <MapContainer center={center} zoom={12} className="h-full w-full">
          <TileLayer
            attribution="&copy; OpenStreetMap"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {geoItems.map((item) => (
            <Marker
              key={item.id}
              position={[Number(item.latitude), Number(item.longitude)]}
            >
              <Popup>
                <div className="w-44 space-y-2">
                  {item.primary_image && (
                    <img
                      src={resolveMediaUrl(item.primary_image)}
                      alt={item.title}
                      className="w-full h-24 object-cover rounded-lg"
                    />
                  )}
                  <p className="font-bold text-xs text-reuse-black m-0 line-clamp-1">
                    {item.title}
                  </p>
                  <p className="font-semibold text-xs text-reuse-olive m-0">
                    {formatPrice(item.price, item.transaction_type)}
                  </p>
                  <Link
                    to={`/items/${item.id}`}
                    className="inline-block text-xs font-semibold underline text-reuse-black"
                  >
                    Voir l’annonce →
                  </Link>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>

      <p className="text-xs text-reuse-gray">
        {geoItems.length} annonce{geoItems.length > 1 ? 's' : ''} géolocalisée
        {geoItems.length > 1 ? 's' : ''} affichée{geoItems.length > 1 ? 's' : ''} sur la carte.
      </p>
    </div>
  );
}
