import { authService } from '../auth/services/authService';
import { API_URL_BASE } from '../../config/api_url_base';

/**
 * Annonces envoyées à la main par le super administrateur.
 * Chaque annonce arrive dans l'écran « Notifications » de l'application
 * mobile, et en alerte sur le téléphone si Firebase est configuré.
 */
const BASE = `${API_URL_BASE}/MapApi/notifications/broadcasts`;

export const CIBLES = [
  { id: 'all_citizens', libelle: 'Tous les citoyens', aide: "Toutes les personnes inscrites comme citoyens." },
  { id: 'zone', libelle: 'Une zone', aide: "Les personnes qui ont signalé un incident dans cette zone." },
  { id: 'field_agents', libelle: 'Les agents de terrain', aide: "Tous les agents, ou ceux d'une organisation." },
  { id: 'user', libelle: 'Une personne', aide: "Une seule personne, choisie par son nom ou son téléphone." },
];

const axios = () => authService.createAuthenticatedAxios();

export const lireHistorique = async () => (await axios().get(`${BASE}/`)).data;

export const compterDestinataires = async (target, targetValue) =>
  (await axios().post(`${BASE}/preview/`, { target, target_value: targetValue || '' })).data;

export const chercherPersonnes = async (texte) =>
  (await axios().get(`${BASE}/recipients/`, { params: { q: texte } })).data;

export const envoyerAnnonce = async ({ target, targetValue, title, message }) =>
  (await axios().post(`${BASE}/`, { target, target_value: targetValue || '', title, message })).data;

/** Message d'erreur de l'API, ou un message général. */
export const messageErreur = (erreur) =>
  erreur?.response?.data?.detail || "L'envoi n'a pas abouti. Vérifiez la connexion et réessayez.";

/** La cible est-elle assez précise pour compter les destinataires ? */
export const cibleComplete = (target, targetValue) =>
  !['zone', 'user'].includes(target) || Boolean((targetValue || '').trim());

export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
