import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Mémoire d'une liste le temps d'aller voir un détail et de revenir.
 *
 * Le détail d'un signalement ou d'une collaboration est une autre route :
 * l'ouvrir démonte la liste. Au retour, la page repartait de zéro — filtres
 * effacés et défilement remis en haut. Sur téléphone, après avoir fait
 * défiler 60 éléments, il fallait tout recommencer.
 *
 * Les lots déjà chargés restent dans le cache SWR ; il ne manquait que les
 * filtres (qui forment la clé du cache) et la position de défilement.
 * sessionStorage les garde pour l'onglet en cours, et les oublie à sa
 * fermeture.
 */

export const lireSession = (cle, initiale) => {
  try {
    const brut = sessionStorage.getItem(cle);
    return brut === null ? initiale : JSON.parse(brut);
  } catch {
    return initiale;
  }
};

export const ecrireSession = (cle, valeur) => {
  try {
    sessionStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    /* stockage plein ou interdit : la liste repartira de zéro, comme avant */
  }
};

/**
 * useState gardé en sessionStorage.
 *
 * @param {string} cle      clé de stockage, propre à la page
 * @param {*} initiale      valeur quand rien n'est gardé
 */
export function useEtatSession(cle, initiale) {
  const [valeur, setValeurBrute] = useState(() => lireSession(cle, initiale));

  const setValeur = useCallback((suivante) => {
    setValeurBrute((precedente) => {
      const nouvelle = typeof suivante === 'function' ? suivante(precedente) : suivante;
      ecrireSession(cle, nouvelle);
      return nouvelle;
    });
  }, [cle]);

  return [valeur, setValeur];
}

/** L'élément ou son premier ancêtre qui défile, sinon la page elle-même. */
const conteneurDefilant = (el) => {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const { overflowY } = getComputedStyle(n);
    if ((overflowY === 'auto' || overflowY === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return document.scrollingElement || document.documentElement;
};

/**
 * Garde la position de défilement de la liste et la rend au retour.
 *
 * @param {string} cle   clé de stockage, propre à la page
 * @param {boolean} pret la liste est affichée avec ses éléments
 * @returns {import('react').RefObject} à poser sur un élément de la liste
 */
export function useDefilementMemorise(cle, pret) {
  const repere = useRef(null);
  const restaure = useRef(false);

  // Restaurer avant que l'écran ne s'affiche, pour éviter un saut visible.
  useLayoutEffect(() => {
    if (restaure.current || !pret || !repere.current) return;
    restaure.current = true;
    const position = lireSession(cle, 0);
    if (position > 0) conteneurDefilant(repere.current).scrollTop = position;
  }, [cle, pret]);

  useEffect(() => {
    if (!pret || !repere.current) return undefined;
    const conteneur = conteneurDefilant(repere.current);
    const cible = conteneur === document.scrollingElement || conteneur === document.documentElement ? window : conteneur;
    let image = 0;
    const surDefilement = () => {
      cancelAnimationFrame(image);
      image = requestAnimationFrame(() => ecrireSession(cle, conteneur.scrollTop));
    };
    cible.addEventListener('scroll', surDefilement, { passive: true });
    return () => {
      cancelAnimationFrame(image);
      cible.removeEventListener('scroll', surDefilement);
    };
  }, [cle, pret]);

  return repere;
}
