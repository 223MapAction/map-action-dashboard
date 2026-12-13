import React, { useState } from 'react';
import useSWR from 'swr';
import { Notification } from 'iconsax-react';
import { useSidebarState } from '../../hooks/useSidebarState';
import { useRechercheDebouncee } from '../../hooks/useRechercheDebouncee';
import { Header, Sidebar } from '../../components/layout';
import { BandeauErreur } from '../../components/molecules/BandeauErreur';
import { Dialogue } from '../../components/molecules/Dialogue';
import { PiedDePage } from '../../components/layout/PiedDePage';
import { getOrganisationsService } from '../organisations/service/organisation_service';
import {
  CIBLES, chercherPersonnes, cibleComplete, compterDestinataires, envoyerAnnonce,
  lireHistorique, messageErreur, pluriel,
} from './annonces_service';
import './annonces.css';

const TITRE_MAX = 120;
const MESSAGE_MAX = 255;

const dateHeure = (iso) => new Date(iso).toLocaleString('fr-FR', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

/** Choix de la personne : recherche par nom, téléphone ou courriel. */
const ChoixPersonne = ({ personne, onChoisir }) => {
  const { saisie, setSaisie, recherche, reinitialiser } = useRechercheDebouncee();
  const { data: resultats, isLoading } = useSWR(
    recherche.trim().length >= 2 ? ['annonce-personnes', recherche.trim()] : null,
    ([, texte]) => chercherPersonnes(texte),
  );

  if (personne) {
    return (
      <div className="an-personne-choisie">
        <span>
          <strong>{personne.name || 'Sans nom'}</strong>
          {personne.phone && <> · {personne.phone}</>}
          {!personne.has_push && <em> · pas d'alerte sur le téléphone</em>}
        </span>
        <button type="button" className="dg-btn dg-btn-texte dg-btn-s" onClick={() => { onChoisir(null); reinitialiser(); }}>
          Changer
        </button>
      </div>
    );
  }

  return (
    <div className="an-recherche">
      <input
        type="search"
        value={saisie}
        onChange={(e) => setSaisie(e.target.value)}
        placeholder="Nom, téléphone ou courriel (2 lettres au moins)"
        aria-label="Chercher la personne"
      />
      {isLoading && <p className="an-aide">Recherche…</p>}
      {resultats && resultats.length === 0 && <p className="an-aide">Personne ne correspond.</p>}
      {resultats && resultats.length > 0 && (
        <ul className="an-resultats">
          {resultats.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onChoisir(p)}>
                <strong>{p.name || 'Sans nom'}</strong>
                <span>{[p.phone, p.user_type].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** Confirmation avant l'envoi : on rappelle qui va recevoir quoi. */
const FenetreConfirmation = ({ annonce, compte, onFermer, onEnvoyer }) => {
  const [envoi, setEnvoi] = useState(false);

  const confirmer = async (close) => {
    setEnvoi(true);
    const reussi = await onEnvoyer();
    setEnvoi(false);
    if (reussi) close();
  };

  return (
    <Dialogue
      onClose={onFermer}
      role="alertdialog"
      taille="sm"
      pile
      verrouille={envoi}
      titre={`Envoyer à ${pluriel(compte.recipients_count, 'personne')} ?`}
      icone={<Notification size={22} color="currentColor" />}
      pied={({ close }) => (
        <>
          <span className="dg-espace" />
          <button type="button" className="dg-btn dg-btn-g" onClick={close} disabled={envoi}>Annuler</button>
          <button type="button" className="dg-btn dg-btn-p" onClick={() => confirmer(close)} disabled={envoi}>
            {envoi ? <><span className="dg-spin" aria-hidden="true" />Envoi…</> : 'Envoyer'}
          </button>
        </>
      )}
    >
      <div className="an-apercu">
        <strong>{annonce.title}</strong>
        <p>{annonce.message}</p>
      </div>
      <p className="an-aide">
        L'annonce apparaîtra dans l'écran « Notifications » de l'application.
        {' '}{compte.push_count > 0
          ? `${pluriel(compte.push_count, 'téléphone')} recevra aussi une alerte.`
          : "Aucun destinataire ne recevra d'alerte sur son téléphone."}
        {' '}Un envoi ne peut pas être retiré.
      </p>
    </Dialogue>
  );
};

export const AnnoncesPage = () => {
  const {
    isOpen: sidebarOpen,
    setOpen: setSidebarOpen,
    isCollapsed: sidebarCollapsed,
    setCollapsed: setSidebarCollapsed,
  } = useSidebarState();

  const [cible, setCible] = useState('all_citizens');
  const zone = useRechercheDebouncee();
  const [organisation, setOrganisation] = useState('');
  const [personne, setPersonne] = useState(null);
  const [titre, setTitre] = useState('');
  const [message, setMessage] = useState('');
  const [aConfirmer, setAConfirmer] = useState(null);
  const [retour, setRetour] = useState(null);

  const valeurCible = { zone: zone.recherche, field_agents: organisation, user: personne?.id }[cible] || '';
  const complete = cibleComplete(cible, valeurCible);

  const historique = useSWR('annonces-historique', lireHistorique, { revalidateOnFocus: false });
  const { data: organisations } = useSWR(
    cible === 'field_agents' ? 'annonces-organisations' : null,
    () => getOrganisationsService(),
    { revalidateOnFocus: false },
  );
  const compte = useSWR(
    complete ? ['annonce-compte', cible, valeurCible] : null,
    ([, c, v]) => compterDestinataires(c, v),
    { revalidateOnFocus: false, keepPreviousData: true },
  );

  const nombre = complete ? compte.data?.recipients_count : null;
  const pret = complete && nombre > 0 && titre.trim() && message.trim() && !compte.isValidating;

  const choisirCible = (id) => {
    setCible(id);
    setRetour(null);
  };

  const envoyer = async () => {
    try {
      const annonce = await envoyerAnnonce({ target: cible, targetValue: valeurCible, title: titre.trim(), message: message.trim() });
      setRetour({ ok: true, texte: `Annonce envoyée à ${pluriel(annonce.recipients_count, 'personne')}.` });
      setTitre('');
      setMessage('');
      historique.mutate();
      return true;
    } catch (erreur) {
      setRetour({ ok: false, texte: messageErreur(erreur) });
      return false;
    }
  };

  return (
    <div className="an-layout">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        isCollapsed={sidebarCollapsed}
        onCollapsedChange={setSidebarCollapsed} hideToggle
      />

      <div className={`an-main ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        <Header onMenuToggle={() => setSidebarOpen(!sidebarOpen)} onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)} sidebarCollapsed={sidebarCollapsed} />

        <main className="an">
          <div className="an-tete">
            <h1>Envoyer une notification</h1>
            <p>Une annonce aux utilisateurs de l'application mobile : alerte, information, remerciement.</p>
          </div>

          <section className="an-carte" aria-labelledby="an-titre-form">
            <h2 id="an-titre-form">Nouvelle annonce</h2>

            <fieldset className="an-cibles">
              <legend>À qui ?</legend>
              {CIBLES.map((c) => (
                <label key={c.id} className={`an-cible ${cible === c.id ? 'is-on' : ''}`}>
                  <input type="radio" name="cible" value={c.id} checked={cible === c.id} onChange={() => choisirCible(c.id)} />
                  <span><strong>{c.libelle}</strong><small>{c.aide}</small></span>
                </label>
              ))}
            </fieldset>

            {cible === 'zone' && (
              <label className="an-champ">
                <span>Zone</span>
                <input
                  type="text"
                  value={zone.saisie}
                  onChange={(e) => zone.setSaisie(e.target.value)}
                  placeholder="Commune, quartier ou ville, par exemple « Commune IV »"
                />
              </label>
            )}

            {cible === 'field_agents' && (
              <label className="an-champ">
                <span>Organisation</span>
                <select value={organisation} onChange={(e) => setOrganisation(e.target.value)}>
                  <option value="">Toutes les organisations</option>
                  {(organisations || []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
            )}

            {cible === 'user' && (
              <div className="an-champ">
                <span>Personne</span>
                <ChoixPersonne personne={personne} onChoisir={setPersonne} />
              </div>
            )}

            <p className="an-compte" role="status">
              {!complete && 'Précisez la cible pour voir le nombre de destinataires.'}
              {complete && compte.error && messageErreur(compte.error)}
              {complete && !compte.error && nombre == null && 'Calcul du nombre de destinataires…'}
              {complete && !compte.error && nombre != null && (
                nombre === 0
                  ? 'Personne ne correspond à cette cible.'
                  : <>
                    <strong>{pluriel(nombre, 'destinataire')}</strong>
                    {' '}dont {compte.data.push_count} avec alerte sur le téléphone
                  </>
              )}
            </p>

            <label className="an-champ">
              <span>Titre <small>{titre.length}/{TITRE_MAX}</small></span>
              <input type="text" value={titre} maxLength={TITRE_MAX} onChange={(e) => setTitre(e.target.value)} placeholder="Par exemple « Alerte crue »" />
            </label>

            <label className="an-champ">
              <span>Message <small>{message.length}/{MESSAGE_MAX}</small></span>
              <textarea rows={4} value={message} maxLength={MESSAGE_MAX} onChange={(e) => setMessage(e.target.value)} placeholder="Ce que les destinataires liront." />
            </label>

            {retour && <p className={`an-retour ${retour.ok ? 'is-ok' : 'is-ko'}`} role="alert">{retour.texte}</p>}

            <div className="an-actions">
              <button
                type="button"
                className="dg-btn dg-btn-p"
                disabled={!pret}
                onClick={() => setAConfirmer({ annonce: { title: titre.trim(), message: message.trim() }, compte: compte.data })}
              >
                Vérifier et envoyer
              </button>
            </div>
          </section>

          <section className="an-carte" aria-labelledby="an-titre-hist">
            <h2 id="an-titre-hist">Annonces déjà envoyées</h2>
            <BandeauErreur erreur={historique.error} onReessayer={historique.mutate} message="Impossible de charger l'historique." />
            {historique.data && historique.data.length === 0 && <p className="an-aide">Aucune annonce pour l'instant.</p>}
            {historique.data && historique.data.length > 0 && (
              <ul className="an-historique">
                {historique.data.map((a) => (
                  <li key={a.id}>
                    <div className="an-hist-tete">
                      <strong>{a.title}</strong>
                      <time dateTime={a.created_at}>{dateHeure(a.created_at)}</time>
                    </div>
                    <p>{a.message}</p>
                    <small>
                      {a.target_label}{a.target === 'zone' && a.target_value ? ` « ${a.target_value} »` : ''}
                      {' · '}{pluriel(a.recipients_count, 'destinataire')}, {a.push_count} avec alerte
                      {a.sender_name ? ` · par ${a.sender_name}` : ''}
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <PiedDePage />
        </main>
      </div>

      {aConfirmer && (
        <FenetreConfirmation
          annonce={aConfirmer.annonce}
          compte={aConfirmer.compte}
          onFermer={() => setAConfirmer(null)}
          onEnvoyer={envoyer}
        />
      )}
    </div>
  );
};

export default AnnoncesPage;
