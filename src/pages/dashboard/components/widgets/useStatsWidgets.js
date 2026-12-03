import { useMemo } from 'react';
import useSWR from 'swr';
import { NIVEAUX_GRAVITE, lireRepartitionApi, couleurGravite, gravite } from '../../../../utils/gravite';
import { getAllIncidentsFilteredService } from '../../service/dashboard_service';
import { getIncidentService } from '../../../incident/service/incident_service';

const ORDRE_GRAVITE = { high: 0, medium: 1, low: 2, unknown: 3 };

export const tempsRelatif = (iso) => {
  if (!iso) return '';
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (Number.isNaN(minutes)) return '';
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const heures = Math.floor(minutes / 60);
  if (heures < 24) return `il y a ${heures} h`;
  const jours = Math.floor(heures / 24);
  if (jours === 1) return 'hier';
  return `il y a ${jours} j`;
};

/** Données des widgets du dashboard, communes au bureau et au mobile. */
export const useStatsWidgets = (stats) => {
  const locationStats = useMemo(() => {
    if (!Array.isArray(stats?.by_zone)) return [];
    const zones = stats.by_zone.map((z) => ({ name: z.name, count: z.count ?? 0 })).slice(0, 5);
    const max = Math.max(...zones.map((z) => z.count), 1);
    return zones.map((z) => ({ ...z, ratio: z.count / max }));
  }, [stats]);

  // Pas de répartition par gravité par localité : by_zone ne donne qu'un total,
  // et la reconstituer coûtait une recherche lourde par localité
  // (/incident/?search=<zone>&page_size=100, plusieurs secondes chacune),
  // plafonnée à 100 lignes et faussée tant que le backend renvoie la même
  // severity pour tous les incidents. Les barres restent d'une seule couleur.
  // À rebrancher quand l'API fournira by_zone[].by_severity.
  const graviteParZone = null;

  // Les signalements non résolus (actifs) du tableau de bord.
  // Parcourt toutes les pages pour avoir la totalité des signalements plateforme (pas seulement les 60 premiers).
  const { data: nonResolus } = useSWR(
    ['incident-filter', 'unresolved', 'all'],
    () => getAllIncidentsFilteredService({ scope: 'unresolved' }),
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  );

  const nonResolusList = useMemo(() => {
    const liste = Array.isArray(nonResolus) ? nonResolus : (nonResolus?.results || []);
    return liste.filter((i) => i.etat !== 'resolved' && !i.is_deleted);
  }, [nonResolus]);

  // `incident.severity` est tenu à jour côté backend dès qu'une prédiction IA est
  // disponible (cf. tasks.analyze_incident_with_model_task sur l'API) : `gravite()`
  // le lit directement, plus besoin de charger la prédiction de chaque incident non
  // résolu de la plateforme un par un (c'est ce qui ralentissait fortement ces widgets).
  const aTraiter = useMemo(() => {
    return nonResolusList
      .filter((i) => (i.etat || 'declared') === 'declared')
      .map((i) => ({ ...i, _gravite: gravite(i) }))
      // Keep only high gravité incidents for "À traiter"
      .filter((i) => i._gravite === 'high')
      .sort((a, b) =>
        ORDRE_GRAVITE[a._gravite] - ORDRE_GRAVITE[b._gravite] ||
        new Date(a.created_at) - new Date(b.created_at)
      );
  }, [nonResolusList]);

  const idsAffiches = aTraiter.slice(0, 4).map((i) => i.id);
  const { data: details } = useSWR(
    idsAffiches.length ? ['a-traiter-details', ...idsAffiches] : null,
    async () => {
      const liste = await Promise.all(idsAffiches.map((id) => getIncidentService(id).catch(() => null)));
      return Object.fromEntries(liste.filter(Boolean).map((d) => [d.id, d]));
    },
    { revalidateOnFocus: false }
  );
  const aAfficher = aTraiter.slice(0, 4).map((i) => {
    const d = details?.[i.id] || {};
    const merged = { ...i, ...d };
    return { ...merged, _gravite: gravite(merged) };
  });

  const isLoadingGravite = !nonResolus;

  const severityData = useMemo(() => {
    if (nonResolusList.length > 0) {
      const compteurs = { high: 0, medium: 0, low: 0 };
      nonResolusList.forEach((inc) => {
        const g = gravite(inc);
        if (compteurs[g] !== undefined) {
          compteurs[g] += 1;
        }
      });
      const total = nonResolusList.length;
      return NIVEAUX_GRAVITE.map(({ cle, libelle }) => ({
        cle,
        label: libelle,
        count: compteurs[cle] || 0,
        percentage: total > 0 ? Math.round(((compteurs[cle] || 0) / total) * 100) : 0,
        color: couleurGravite(cle),
      }));
    }

    return NIVEAUX_GRAVITE.map(({ cle, libelle }) => ({
      cle,
      label: libelle,
      count: 0,
      percentage: null,
      color: couleurGravite(cle),
    }));
  }, [nonResolusList]);

  const totalGravite = isLoadingGravite
    ? (stats?.total_alerts || nonResolusList.length || 0)
    : severityData.reduce((s, x) => s + (x.count || 0), 0);
  const sommePourcent = severityData.reduce((s, x) => s + (x.percentage || 0), 0) || 1;

  return {
    locationStats,
    graviteParZone,
    nonResolus,
    aTraiter,
    aAfficher,
    severityData,
    totalGravite,
    sommePourcent,
    isLoadingGravite,
  };
};

export default useStatsWidgets;
