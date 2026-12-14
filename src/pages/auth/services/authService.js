import axios from 'axios';
import { mutate } from 'swr';
import { API_URL_BASE } from '../../../config/api_url_base';
import { logger } from '../../../utils/logger';

const API_URL = API_URL_BASE;

// Une seule opération de refresh à la fois. Sans ce verrou, dix requêtes qui
// prennent un 401 en même temps déclencheraient dix POST /token/refresh/,
// et les derniers échoueraient avec un refresh token déjà consommé.
let refreshPromise = null;

// Ces routes ne doivent jamais déclencher de rejeu : un 401 y est une réponse
// métier légitime, et rejouer créerait une boucle infinie.
const NO_RETRY_PATHS = ['/MapApi/login/', '/MapApi/token/refresh/'];

// Clés de stockage
const STORAGE_KEYS = {
  ACCESS_TOKEN: 'access_token',
  REFRESH_TOKEN: 'refresh_token',
  USER: 'user',
  USER_ID: 'user_id',
  FIRST_NAME: 'first_name',
  ZONE: 'zone',
  USER_TYPE: 'user_type',
  ORGANISATION: 'organisation',
};

export const authService = {
  /**
   * Connexion de l'utilisateur
   * @param {Object} credentials - { email, password }
   * @returns {Promise<Object>} - Données de l'utilisateur connecté
   */
  login: async (credentials) => {
    try {
      // 1. Authentification
      const authResponse = await axios.post(
        `${API_URL}/MapApi/login/`,
        credentials
      );

      const { access, refresh } = authResponse.data;

      if (!access) {
        throw new Error('Token d\'accès non reçu');
      }

      // 2. Récupération des informations utilisateur
      const userResponse = await axios.get(
        `${API_URL}/MapApi/user_retrieve/`,
        {
          headers: {
            Authorization: `Bearer ${access}`,
          },
        }
      );


      const userData = userResponse.data.data || userResponse.data;


      // 3. Stockage dans sessionStorage
      sessionStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, access);
      sessionStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refresh);
      sessionStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(userData));
      sessionStorage.setItem(STORAGE_KEYS.USER_ID, userData.id);
      sessionStorage.setItem(STORAGE_KEYS.FIRST_NAME, userData.first_name);
      sessionStorage.setItem(STORAGE_KEYS.ZONE, userData.adress);
      sessionStorage.setItem(STORAGE_KEYS.USER_TYPE, userData.user_type);
      sessionStorage.setItem(STORAGE_KEYS.ORGANISATION, userData.organisation);

      return {
        success: true,
        user: userData,
        tokens: { access, refresh },
      };
    } catch (error) {
      logger.error('[AUTH] Erreur complète:', error);
      logger.error('[AUTH] Status:', error.response?.status);
      logger.error('[AUTH] Data:', error.response?.data);
      logger.error('[AUTH] Headers:', error.response?.headers);

      if (error.response?.status === 401) {
        throw {
          detail: 'Identifiants incorrects. Vérifiez votre email et mot de passe.',
          status: 401,
          originalError: error.response?.data
        };
      }

      throw error.response?.data || error.message || 'Erreur de connexion';
    }
  },

  /**
   * Déconnexion de l'utilisateur
   */
  logout: () => {
    // Effacer tous les caches SWR
    mutate(
      () => true, // Matcher toutes les clés
      undefined,  // Pas de nouvelles données
      { revalidate: false } // Ne pas revalider
    );

    // Effacer le sessionStorage
    Object.values(STORAGE_KEYS).forEach((key) => {
      sessionStorage.removeItem(key);
    });

  },

  /**
   * Récupère l'utilisateur courant
   * @returns {Object|null}
   */
  getCurrentUser: () => {
    const user = sessionStorage.getItem(STORAGE_KEYS.USER);
    return user ? JSON.parse(user) : null;
  },

  /**
   * Vérifie si l'utilisateur est authentifié
   * @returns {boolean}
   */
  isAuthenticated: () => {
    return !!sessionStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  },

  /**
   * Récupère le token d'accès
   * @returns {string|null}
   */
  getAccessToken: () => {
    return sessionStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  },

  /**
   * Récupère le token de rafraîchissement
   * @returns {string|null}
   */
  getRefreshToken: () => {
    return sessionStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
  },

  /**
   * Rafraîchit le token d'accès
   * @returns {Promise<string|null>}
   */
  refreshToken: async () => {
    const refresh = sessionStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
    if (!refresh) return null;

    try {
      const response = await axios.post(`${API_URL}/MapApi/token/refresh/`, {
        refresh,
      });
      const { access } = response.data;
      sessionStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, access);
      return access;
    } catch (error) {
      logger.error('Token refresh error:', error);
      authService.logout();
      return null;
    }
  },

  /**
   * Demande de réinitialisation du mot de passe (envoi du code par email)
   * @param {string} email - Adresse e-mail de l'utilisateur
   * @returns {Promise<Object>} - { message: string }
   */
  requestPasswordReset: async (email) => {
    try {
      const response = await axios.post(`${API_URL}/MapApi/password/`, { email });
      return response.data;
    } catch (error) {
      logger.error('[AUTH] Erreur requestPasswordReset:', error);
      throw error.response?.data || error.message || 'Erreur lors de l\'envoi de l\'e-mail';
    }
  },

  /**
   * Confirme la réinitialisation du mot de passe avec le code reçu par email
   * @param {Object} payload - { email, code, new_password }
   * @returns {Promise<Object>} - { message: string }
   */
  confirmPasswordReset: async ({ email, code, new_password }) => {
    try {
      const response = await axios.post(`${API_URL}/MapApi/password_reset/`, {
        email,
        code,
        new_password,
        new_password_confirm: new_password,
      });
      return response.data;
    } catch (error) {
      logger.error('[AUTH] Erreur confirmPasswordReset:', error);
      throw error.response?.data || error.message || 'Erreur lors de la réinitialisation';
    }
  },

  /**
   * Change le mot de passe de l'utilisateur connecté
   * @param {Object} payload - { old_password, new_password }
   * @returns {Promise<Object>} - { message: string }
   */
  changePassword: async ({ old_password, new_password }) => {
    try {
      const token = authService.getAccessToken();
      if (!token) {
        throw new Error('Utilisateur non authentifié');
      }

      const response = await axios.put(
        `${API_URL}/MapApi/change_password/`,
        { old_password, new_password },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      return response.data;
    } catch (error) {
      logger.error('[AUTH] Erreur changePassword:', error);
      throw error.response?.data || error.message || 'Erreur lors du changement de mot de passe';
    }
  },


  /**
   * Crée une instance axios configurée avec le token
   * @returns {AxiosInstance}
   */
  createAuthenticatedAxios: () => {
    const token = authService.getAccessToken();
    const instance = axios.create({
      baseURL: API_URL,
      headers: {
        Authorization: token ? `Bearer ${token}` : '',
        'Content-Type': 'application/json',
      },
    });

    instance.interceptors.response.use(
      (response) => response,
      async (error) => {
        const original = error.config;
        const status = error.response?.status;

        const isRetryable =
          status === 401 &&
          original &&
          !original._retry &&
          !NO_RETRY_PATHS.some((path) => (original.url || '').includes(path));

        if (!isRetryable) {
          return Promise.reject(error);
        }

        original._retry = true;

        // Les requêtes concurrentes s'abonnent au refresh en cours
        // au lieu d'en démarrer chacune un nouveau.
        if (!refreshPromise) {
          refreshPromise = authService.refreshToken().finally(() => {
            refreshPromise = null;
          });
        }

        const newToken = await refreshPromise;

        if (!newToken) {
          // refreshToken() a déjà appelé logout() en cas d'échec.
          window.location.assign('/login');
          return Promise.reject(error);
        }

        original.headers = { ...original.headers, Authorization: `Bearer ${newToken}` };
        return instance(original);
      }
    );

    return instance;
  },
};

export default authService;

