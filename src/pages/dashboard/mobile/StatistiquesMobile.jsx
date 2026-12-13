import { useRef } from 'react';
import { couleurGravite } from '../../../utils/gravite';
import { titreIncident } from '../../../utils/titreIncident';
import { useStatsWidgets, tempsRelatif } from '../components/widgets/useStatsWidgets';
import { useFeuille } from './useFeuille';
import { BoutonFermer } from './BoutonFermer';

const pourcentage = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0);
const nombre = (n) => n.toLocaleString('fr-FR');

/**
 * Écran 9 : statistiques, panneau tiré par-dessus la carte. Chaque action
 * pilote la carte, donc referme le panneau pour la montrer.
 */
export const StatistiquesMobile = ({ stats, statut, zoneActive, graviteActive, onStatut, onZone, onGravite, onIncident, onFermer }) => {
  const { locationStats, graviteParZone, nonResolus, aTraiter, aAfficher, severityData, totalGravite, sommePourcent, isLoadingGravite } = useStatsWidgets(stats);
  const debutGeste = useRef(null);
  const { fermer, classe } = useFeuille(onFermer);

  const total = stats?.total_alerts ?? 0;
  const resolus = stats?.resolved_incidents ?? 0;
  const pris = stats?.active_responses ?? 0;
  const enAttente = Math.max(total - resolus - pris, 0);

  const indicateurs = [
    { id: null, libelle: 'Total', valeur: total, note: `${nombre(enAttente)} en attente`, classe: 'dm-note-attente' },
    { id: 'taken', libelle: 'Pris en compte', valeur: pris, note: `${pourcentage(pris, total)} %`, classe: 'dm-note-prise' },
    { id: 'resolved', libelle: 'Résolus', valeur: resolus, note: `${pourcentage(resolus, total)} %`, classe: 'dm-note-resolu' },
  ];

  // Segments du conic-gradient : chaque part commence où finit la précédente.
  // Calcul sans variable réassignée pendant le rendu (règle react-hooks/immutability).
  const anneau = severityData
    .reduce((segments, s) => {
      const debut = segments.length ? segments[segments.length - 1].fin : 0;
      const fin = debut + (s.percentage / sommePourcent) * 100;
      return [...segments, { couleur: s.color, debut, fin }];
    }, [])
    .map(({ couleur, debut, fin }) => `${couleur} ${debut}% ${fin}%`)
    .join(', ');

  return (
    <section className={`dm-stats dm-feuille ${classe}`} aria-label="Vue d'ensemble">
      <button
        type="button"
        className="dm-stats-poignee"
        aria-label="Réduire le panneau"
        onClick={fermer}
        onTouchStart={(e) => { debutGeste.current = e.touches[0].clientY; }}
        onTouchEnd={(e) => {
          if (debutGeste.current !== null && e.changedTouches[0].clientY - debutGeste.current > 40) fermer();
          debutGeste.current = null;
        }}
      >
        <span className="dm-poignee" />
      </button>

      <div className="dm-stats-corps">
        <div className="dm-stats-titre">
          <h1>Statistiques</h1>
          <BoutonFermer onClick={fermer} libelle="Fermer les statistiques" />
        </div>

        <div className="dm-indicateurs">
          {indicateurs.map((m) => (
            <button
              key={m.libelle}
              type="button"
              className={statut === m.id ? 'is-actif' : ''}
              aria-pressed={statut === m.id}
              onClick={() => onStatut(m.id)}
            >
              <span>{m.libelle}</span>
              <b>{stats ? nombre(m.valeur) : '–'}</b>
              {stats && <span className={m.classe}>{m.note}</span>}
            </button>
          ))}
        </div>

        <section className="dm-stats-section" aria-labelledby="dm-prio">
          <div className="dm-stats-entete">
            <h2 id="dm-prio">À traiter en priorité</h2>
            {nonResolus && <span>{nombre(aTraiter.length)} en attente</span>}
          </div>
          {nonResolus && aTraiter.length === 0 ? (
            <p className="dm-vide">Rien à traiter.</p>
          ) : (
            <ul className="dm-liste">
              {aAfficher.slice(0, 2).map((incident) => {
                const photo = incident.thumbnail || incident.photo;
                return (
                  <li key={incident.id}>
                    <button type="button" className="dm-prio" onClick={() => onIncident(incident.id)}>
                      <span className="dm-prio-photo" style={photo ? { backgroundImage: `url(${photo})` } : undefined}>
                        <i style={{ backgroundColor: couleurGravite(incident._gravite) }} />
                      </span>
                      <span className="dm-prio-texte">
                        <b>{titreIncident(incident)}</b>
                        <span>{[incident.zone, tempsRelatif(incident.created_at)].filter(Boolean).join(' · ')}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="dm-stats-section" aria-labelledby="dm-loc">
          <div className="dm-stats-entete">
            <h2 id="dm-loc">Par localité</h2>
            <span>Toucher pour zoomer</span>
          </div>
          {stats && locationStats.length === 0 ? (
            <p className="dm-vide">Aucune donnée pour ce périmètre.</p>
          ) : (
            <ul className="dm-liste">
              {locationStats.map((zone) => {
                const c = graviteParZone?.[zone.name];
                const somme = c ? c.high + c.medium + c.low : 0;
                return (
                  <li key={zone.name}>
                    <button
                      type="button"
                      className={`dm-zone ${zoneActive === zone.name ? 'is-actif' : ''}`}
                      aria-pressed={zoneActive === zone.name}
                      disabled={zone.name === 'Zone inconnue'}
                      onClick={() => onZone(zoneActive === zone.name ? null : zone.name)}
                    >
                      <span className="dm-zone-ligne"><b>{zone.name}</b><span>{nombre(zone.count)}</span></span>
                      <span className="dm-zone-barre" aria-hidden="true">
                        {somme > 0 ? ['high', 'medium', 'low'].map((cle) => (
                          <span key={cle} style={{ width: `${(c[cle] / somme) * 100}%`, backgroundColor: couleurGravite(cle) }} />
                        )) : <span style={{ width: `${Math.max(zone.ratio * 100, 4)}%`, backgroundColor: 'var(--color-primary)' }} />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="dm-stats-section" aria-labelledby="dm-grav">
          <h2 id="dm-grav">Gravité</h2>
          <div className="dm-gravite">
            {isLoadingGravite ? (
              <svg viewBox="0 0 120 120" className="severity-donut" role="img" aria-label="Chargement gravité">
                <circle cx="60" cy="60" r="43" fill="none" stroke="var(--color-border)" strokeWidth="18" strokeDasharray="16 8" className="donut-spin" />
                <text x="60" y="58" textAnchor="middle" className="donut-total">{totalGravite > 0 ? nombre(totalGravite) : '…'}</text>
                <text x="60" y="74" textAnchor="middle" className="donut-sub">{/* placeholder for subtext */}</text>
              </svg>
            ) : totalGravite === 0 ? (
              <svg viewBox="0 0 120 120" className="severity-donut" role="img" aria-label="Aucun signalement actif">
                <circle cx="60" cy="60" r="43" fill="none" stroke="var(--color-border)" strokeWidth="18" />
              </svg>
            ) : (
              <svg viewBox="0 0 120 120" className="severity-donut" role="img" aria-label="Répartition par gravité"
                style={{ background: `conic-gradient(${anneau})` }}>
                {/* paths rendered in desktop widget */}
              </svg>
            )}
            <div className="dm-gravite-liste">
              {severityData.map((s) => (
                <button
                  key={s.cle}
                  type="button"
                  aria-pressed={graviteActive === s.cle}
                  style={graviteActive === s.cle ? { backgroundColor: `var(--color-severity-${s.cle}-surface)` } : undefined}
                  onClick={() => onGravite(graviteActive === s.cle ? null : s.cle)}
                >
                  <i style={{ backgroundColor: s.color }} />
                  <span>{s.label}</span>
                  {s.percentage} %
                </button>
              ))}
            </div>
          </div>
        </section>
        <div />
      </div>
    </section>
  );
};

export default StatistiquesMobile;
