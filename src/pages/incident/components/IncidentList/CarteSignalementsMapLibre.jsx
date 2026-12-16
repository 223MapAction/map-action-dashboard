import 'maplibre-gl/dist/maplibre-gl.css';
import { Map, Marker, Popup, NavigationControl } from '@vis.gl/react-maplibre';

/**
 * Carte MapLibre de la liste des signalements.
 */
export const CarteSignalementsMapLibre = ({ carteRef, mapStyle, initialViewState, points, selection, onSelect, fiche }) => (
  <Map
    ref={carteRef}
    reuseMaps
    initialViewState={initialViewState}
    style={{ width: '100%', height: '100%' }}
    mapStyle={mapStyle}
    dragRotate={false}
  >
    {points.map((p) => (
      <Marker key={p.id} longitude={p.lng} latitude={p.lat} anchor="center" onClick={(e) => { e.originalEvent.stopPropagation(); onSelect(p.id); }}>
        <button
          type="button"
          className={`sg-point sg-g-${p.niveau} ${selection?.id === p.id ? 'is-on' : ''}`}
          aria-label={p.libelle}
          aria-pressed={selection?.id === p.id}
        />
      </Marker>
    ))}
    {selection && (
      <Popup
        longitude={selection.lng}
        latitude={selection.lat}
        anchor="bottom"
        offset={18}
        closeButton={false}
        closeOnClick={false}
        maxWidth="320px"
        className="sg-popup"
      >
        {fiche}
      </Popup>
    )}
    <NavigationControl position="top-right" showCompass={false} />
  </Map>
);

export default CarteSignalementsMapLibre;
