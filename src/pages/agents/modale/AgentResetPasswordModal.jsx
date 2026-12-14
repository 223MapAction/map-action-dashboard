import React, { useState } from 'react';
import { CloseCircle, Key, Refresh, Copy, Eye, EyeSlash } from 'iconsax-react';
import { useAgentsContext } from './AgentsModalContext';
import { adminResetPasswordService } from '../service/members_service';
import { Dialogue } from '../../../components/molecules/Dialogue';

const IcoCle = () => <Key size={20} variant="Linear" color="currentColor" aria-hidden="true" />;

/** Génère un mot de passe lisible mais imprévisible (12 caractères, 4 jeux). */
const genererMotDePasse = () => {
  const majuscules = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const minuscules = 'abcdefghijkmnopqrstuvwxyz';
  const chiffres = '23456789';
  const speciaux = '!@#$%?';
  const jeux = [majuscules, minuscules, chiffres, speciaux];
  const tirer = (jeu) => jeu[Math.floor(Math.random() * jeu.length)];
  // Un caractère de chaque jeu garanti, puis le reste au hasard parmi tout.
  const tout = majuscules + minuscules + chiffres + speciaux;
  const base = jeux.map(tirer);
  while (base.length < 12) base.push(tirer(tout));
  // Mélange pour ne pas toujours avoir majuscule/minuscule/chiffre/spécial dans cet ordre.
  for (let i = base.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  return base.join('');
};

/**
 * Le super admin impose un nouveau mot de passe à un agent sans passer par
 * l'e-mail de réinitialisation : utile quand l'agent n'a plus accès à sa
 * boîte mail, ou pour un dépannage immédiat.
 */
const FenetreReset = () => {
  const { resetPasswordModal, closeResetPasswordModal, afficherToast } = useAgentsContext();
  const agent = resetPasswordModal.agent;

  const [motDePasse, setMotDePasse] = useState(genererMotDePasse);
  const [visible, setVisible] = useState(true);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [termine, setTermine] = useState(false);
  const [copie, setCopie] = useState(false);

  const regenerer = () => { setMotDePasse(genererMotDePasse()); setCopie(false); };

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(motDePasse);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      // Le presse-papiers peut être refusé (contexte non sécurisé, permission) :
      // le mot de passe reste affiché, l'admin peut le copier à la main.
    }
  };

  const confirmer = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      await adminResetPasswordService(agent.id, motDePasse);
      setTermine(true);
    } catch (err) {
      setErreur(
        err?.response?.data?.detail || err?.response?.data?.error || err?.response?.data?.message
        || 'Le mot de passe n’a pas pu être réinitialisé. Réessayez dans un instant.',
      );
    } finally {
      setEnvoi(false);
    }
  };

  const fermerEtAvertir = (close) => {
    close();
    afficherToast(`Mot de passe de ${agent?.fullName} réinitialisé`);
  };

  return (
    <Dialogue
      onClose={closeResetPasswordModal}
      taille="sm"
      verrouille={envoi}
      titre={termine ? 'Mot de passe réinitialisé' : `Réinitialiser le mot de passe de ${agent?.fullName || 'cet agent'}`}
      sousTitre={termine ? undefined : 'Aucun e-mail n’est envoyé : communiquez ce mot de passe vous-même, par un canal sûr.'}
      icone={<IcoCle />}
      pied={({ close }) => termine ? (
        <>
          <span className="dg-espace" />
          <button type="button" className="dg-btn dg-btn-p" onClick={() => fermerEtAvertir(close)}>Terminé</button>
        </>
      ) : (
        <>
          <span className="dg-espace" />
          <button type="button" className="dg-btn dg-btn-g" onClick={close} disabled={envoi}>Annuler</button>
          <button type="button" className="dg-btn dg-btn-p" onClick={confirmer} disabled={envoi}>
            {envoi ? <><span className="dg-spin" aria-hidden="true" />Réinitialisation…</> : 'Réinitialiser'}
          </button>
        </>
      )}
    >
      {erreur && (
        <div className="dg-alerte dg-alerte-ko" role="alert">
          <CloseCircle size={18} variant="Bold" color="currentColor" /><span>{erreur}</span>
        </div>
      )}

      {termine ? (
        <p className="ad-texte">
          Le nouveau mot de passe est actif immédiatement. Transmettez-le à <b>{agent?.fullName}</b> ; il ne sera plus affiché ensuite.
        </p>
      ) : null}

      <label className="dg-champ" htmlFor="arp-mdp">
        Nouveau mot de passe
        <span className="af-tel" style={{ gap: 6 }}>
          <input
            id="arp-mdp"
            data-autofocus
            type={visible ? 'text' : 'password'}
            className="dg-input"
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
            readOnly={termine}
            style={{ letterSpacing: '0.04em', fontFamily: 'monospace' }}
          />
          <button type="button" className="field-toggle" onClick={() => setVisible((v) => !v)} aria-label={visible ? 'Masquer' : 'Afficher'}>
            {visible ? <EyeSlash size={18} color="currentColor" /> : <Eye size={18} color="currentColor" />}
          </button>
          {!termine && (
            <button type="button" className="field-toggle" onClick={regenerer} disabled={envoi} aria-label="Générer un autre mot de passe">
              <Refresh size={18} color="currentColor" />
            </button>
          )}
          <button type="button" className="field-toggle" onClick={copier} aria-label="Copier le mot de passe">
            <Copy size={18} color="currentColor" />
          </button>
        </span>
        {copie && <small style={{ color: 'var(--color-success-text, #2e7d32)' }}>Copié !</small>}
      </label>
    </Dialogue>
  );
};

export const AgentResetPasswordModal = () => {
  const { resetPasswordModal } = useAgentsContext();
  return resetPasswordModal?.open ? <FenetreReset /> : null;
};

export default AgentResetPasswordModal;
