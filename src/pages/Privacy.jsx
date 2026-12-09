// ATTENTION, À FAIRE AVANT LA MISE EN PRODUCTION : ce texte doit être relu et validé par un juriste
// (loi ivoirienne n° 2013-450 du 19 juin 2013 et, lorsqu'il s'applique, RGPD). Compléter aussi les sous-traitants
// marqués « À préciser » (hébergeur, fournisseur d'e-mails). Les polices sont chargées depuis Google Fonts
// (src/index.css) : ce tiers est déclaré ci-dessous ; à retirer si les polices sont un jour auto-hébergées.
import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ChevronRight, Lock } from "lucide-react";
import Logo from "@/components/revone/Logo";
import { Diamond } from "@/components/landing/BrandMark";
import { tr } from "@/i18n";

const CONTACT = "privacy@revone.io";
const UPDATED = tr("1er décembre 2026");
const VERSION = "2.0";

const TOC = [
  { id: "responsable", label: tr("Responsable du traitement") },
  { id: "donnees", label: tr("Données traitées") },
  { id: "finalites", label: tr("Finalités et bases légales") },
  { id: "destinataires", label: tr("Destinataires et sous-traitants") },
  { id: "conservation", label: tr("Durées de conservation") },
  { id: "droits", label: tr("Vos droits") },
  { id: "cookies", label: tr("Cookies et stockage local") },
  { id: "securite", label: tr("Sécurité") },
  { id: "modifications", label: tr("Modifications") },
  { id: "contact", label: tr("Contact") },
];

export default function Privacy() {
  const { hash } = useLocation();
  // Arrivée par un lien vers une section (ex. /privacy#cookies)
  useEffect(() => {
    if (!hash) return undefined;
    const t = window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 80);
    return () => window.clearTimeout(t);
  }, [hash]);

  return (
    <div className="min-h-screen" style={{ background: "var(--bg-base)" }}>
      <header className="sticky top-0 z-10" style={{ background: "var(--bg-translucent)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", borderBottom: "1px solid var(--separator)" }}>
        <div className="max-w-6xl mx-auto h-16 px-5 md:px-10 flex items-center justify-between">
          <Link to="/" className="rv-back">
            <ArrowLeft size={16} aria-hidden />{" "}{tr("Retour à l'accueil")}</Link>
          <Logo size={20} />
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 md:px-10 py-12 md:py-16">
        <div className="max-w-3xl">
          <span className="rv-icon-tile rounded-rv-md w-12 h-12 mb-6" style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)" }}>
            <Lock size={21} aria-hidden />
          </span>
          <p className="label-tech mb-3" style={{ color: "var(--gold-dark)", fontSize: 11 }}>{tr("Document officiel")}</p>
          <h1 className="font-display leading-[1.15]" style={{ fontSize: "clamp(1.6rem, 4vw, 2.4rem)", color: "var(--text-primary)" }}>{tr("POLITIQUE DE CONFIDENTIALITÉ")}</h1>
          <p className="mt-3 font-body text-[14px]" style={{ color: "var(--text-muted)" }}>{tr("Version")}{" "}{VERSION}{tr(", mise à jour le")}{" "}{UPDATED}.</p>

          <div className="rv-card mt-8 p-5 md:p-6">
            <h2 className="font-display text-[13px] uppercase tracking-[0.12em]" style={{ color: "var(--gold-dark)" }}>{tr("L'essentiel")}</h2>
            <ul className="mt-4 space-y-2.5 font-body text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              <Li>{tr("Vos documents sont chiffrés au repos, avec une clé propre à chaque fichier.")}</Li>
              <Li>{tr("La consultation d'un document partagé est journalisée pour son propriétaire, après information et accord du lecteur.")}</Li>
              <Li>{tr("La localisation précise d'un lecteur n'est utilisée qu'avec son consentement ; à défaut, elle est approximative.")}</Li>
              <Li>{tr("Aucun traceur publicitaire. Aucune revente de données.")}</Li>
              <Li>{tr("Export et suppression de votre compte en libre-service.")}</Li>
            </ul>
          </div>
        </div>

        <div className="mt-12 grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          <nav aria-label={tr("Sommaire")} className="lg:sticky lg:top-24 self-start">
            <p className="label-tech mb-3">{tr("Sommaire")}</p>
            <ol className="space-y-1 font-body text-[14px]">
              {TOC.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="flex gap-2 py-1 transition-colors hover:text-[var(--text-primary)]" style={{ color: "var(--text-secondary)" }}>
                    <span className="font-display text-[11px] pt-[3px] w-5 flex-shrink-0" style={{ color: "var(--gold-dark)" }}>{i + 1}.</span>
                    {s.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="max-w-3xl space-y-12 font-body text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            <Section n={1} id="responsable" title={tr("Responsable du traitement")}>
              <p>{tr("Le responsable des traitements décrits ici est la startup ivoirienne")}{" "}<Strong>{tr("REVONE")}</Strong>{tr(", immatriculée et opérant en Côte d'Ivoire, éditrice de la plateforme accessible à l'adresse")}{" "}<Strong>{tr("revone.io")}</Strong>{tr(". Pour toute question relative à vos données :")}{" "}<Mail />.
              </p>
              <p>{tr("Pour le journal de consultation d'un document partagé, REVONE agit pour le compte de l'utilisateur qui partage ce document (le « propriétaire ») : c'est lui qui décide de partager le document et d'en suivre la consultation.")}</p>
            </Section>

            <Section n={2} id="donnees" title={tr("Données traitées")}>
              <Block title={tr("Votre compte (utilisateurs)")}>
                <Li>{tr("Prénom, nom, adresse e-mail et, si vous l'indiquez, votre entreprise.")}</Li>
                <Li>{tr("Si vous utilisez « Continuer avec Google » : votre nom, votre adresse e-mail et l'identifiant de votre compte Google. REVONE n'accède ni à vos contacts, ni à vos e-mails, ni à vos fichiers Google.")}</Li>
                <Li>{tr("Mot de passe, conservé uniquement sous forme d'empreinte (jamais en clair).")}</Li>
                <Li>{tr("Informations de profil que vous choisissez de compléter plus tard (fonction, secteur, pays, par exemple), préférences de notification et paramètres de double authentification.")}</Li>
                <Li>{tr("Date d'acceptation des conditions d'utilisation et dates de connexion.")}</Li>
              </Block>
              <Block title={tr("Vos documents")}>
                <Li>{tr("Les fichiers que vous importez, chiffrés au repos en AES-256-GCM avec une clé propre à chaque fichier.")}</Li>
                <Li>{tr("Leurs métadonnées (nom, type, taille, empreinte SHA-256 du contenu) et les réglages de protection et de partage que vous définissez.")}</Li>
              </Block>
              <Block title={tr("Le journal de consultation (lecteurs)")}>
                <p className="mb-3">{tr("Lorsqu'une personne ouvre un document partagé par lien (le « lecteur »), les éléments suivants sont enregistrés :")}</p>
                <Li>{tr("la date et l'heure de chaque événement ;")}</Li>
                <Li>{tr("l'adresse IP ;")}</Li>
                <Li>{tr("la localisation : précise uniquement si le lecteur y consent et l'autorise dans son navigateur, sinon approximative, déduite de l'adresse IP ;")}</Li>
                <Li>{tr("l'appareil et le navigateur (type d'appareil, système, navigateur, langue, fuseau horaire, taille d'écran) ;")}</Li>
                <Li>{tr("les actions autorisées ou bloquées : ouverture, tentative de capture d'écran, de copie, d'impression ou de téléchargement, accès refusé ;")}</Li>
                <Li>{tr("le nom et l'adresse e-mail du lecteur, lorsque le lien les demande.")}</Li>
                <p className="mt-3">{tr("Le lecteur est informé de cette journalisation et donne son accord avant l'ouverture du document.")}</p>
              </Block>
              <Block title={tr("Vos messages")}>
                <Li>{tr("Nom, adresse e-mail, sujet et contenu des messages envoyés par le formulaire de contact.")}</Li>
              </Block>
              <Block title={tr("Données techniques de sécurité")}>
                <Li>{tr("Adresse IP et compteurs de tentatives, utilisés pour limiter les abus (tentatives de connexion répétées, par exemple).")}</Li>
              </Block>
            </Section>

            <Section n={3} id="finalites" title={tr("Finalités et bases légales")}>
              <Table
                head={[tr("Finalité"), tr("Base légale")]}
                rows={[
                  [tr("Créer et gérer votre compte, vous authentifier"), tr("Exécution du contrat (conditions d'utilisation)")],
                  [tr("Héberger, chiffrer et partager vos documents"), tr("Exécution du contrat")],
                  [tr("Journaliser les consultations, détecter les tentatives de capture et alerter le propriétaire"), tr("Intérêt légitime du propriétaire à protéger ses documents, avec information et accord préalable du lecteur")],
                  [tr("Localiser précisément le lecteur"), tr("Consentement du lecteur, révocable dans les réglages de son navigateur")],
                  [tr("Conserver des éléments de preuve en cas de fuite ou de litige"), tr("Intérêt légitime : constatation, exercice ou défense de droits en justice")],
                  [tr("Sécuriser le service (limitation des tentatives, verrouillage, sauvegardes)"), tr("Intérêt légitime")],
                  [tr("Répondre à vos messages"), tr("Intérêt légitime, ou mesures précontractuelles à votre demande")],
                  [tr("Vous adresser des informations commerciales"), tr("Consentement, uniquement si vous l'avez donné")],
                ]}
              />
              <p>{tr("Ces traitements s'inscrivent dans le cadre de la loi ivoirienne n° 2013-450 du 19 juin 2013 relative à la protection des données à caractère personnel et, lorsqu'il s'applique, du Règlement général sur la protection des données (RGPD).")}</p>
            </Section>

            <Section n={4} id="destinataires" title={tr("Destinataires et sous-traitants")}>
              <p>{tr("REVONE ne vend ni ne loue vos données. Elles sont accessibles :")}</p>
              <ul className="space-y-2">
                <Li>{tr("au")}{" "}<Strong>{tr("propriétaire du document")}</Strong>{tr(", pour le journal de consultation de ses propres documents ;")}</Li>
                <Li>{tr("aux")}{" "}<Strong>{tr("autorités judiciaires ou administratives")}</Strong>{tr(", sur réquisition légale uniquement ;")}</Li>
                <Li>{tr("aux sous-traitants techniques listés ci-dessous, pour ce qui est strictement nécessaire à leur mission.")}</Li>
              </ul>
              <Table
                head={["Sous-traitant", tr("Rôle"), "Conditions"]}
                rows={[
                  [tr("Hébergeur"), tr("Hébergement de la plateforme, des fichiers chiffrés et des sauvegardes"), tr("À préciser")],
                  [tr("Fournisseur d'e-mails"), tr("Envoi des codes de vérification, des alertes et des liens de réinitialisation"), tr("À préciser")],
                  ["ipapi.co", tr("Localisation approximative à partir de l'adresse IP"), tr("Appelé depuis le navigateur du lecteur, après son consentement")],
                  ["OpenStreetMap (Nominatim)", tr("Géocodage inverse : conversion des coordonnées en pays, ville, commune, quartier et rue"), tr("Appelé depuis nos serveurs, uniquement après le consentement et l'autorisation de localisation du lecteur ; seules les coordonnées sont transmises")],
                  ["Google (connexion)", tr("Vérification de votre identité lorsque vous choisissez « Continuer avec Google »"), tr("Uniquement à votre demande ; vous êtes redirigé vers Google")],
                  ["Google Fonts", tr("Fourniture des polices d'affichage"), tr("Le navigateur contacte les serveurs de Google, qui reçoivent l'adresse IP ; aucun cookie")],
                ]}
              />
              <p>{tr("Certains de ces services peuvent traiter des données hors de Côte d'Ivoire. Ces transferts sont encadrés par des garanties appropriées, conformément à la réglementation applicable.")}</p>
            </Section>

            <Section n={5} id="conservation" title={tr("Durées de conservation")}>
              <Table
                head={[tr("Données"), tr("Durée")]}
                rows={[
                  ["Compte", tr("Jusqu'à la suppression du compte")],
                  ["Documents", tr("Jusqu'à leur suppression par le propriétaire, ou la suppression de son compte")],
                  ["Journal de consultation", tr("Conservé avec le compte du propriétaire, comme élément de preuve ; effacé à la suppression de ce compte")],
                  [tr("Sauvegardes chiffrées"), tr("Renouvelées sur 14 jours : une donnée effacée disparaît des sauvegardes au terme de ce cycle")],
                  ["Messages de contact", tr("Le temps nécessaire au traitement de votre demande")],
                ]}
              />
            </Section>

            <Section n={6} id="droits" title={tr("Vos droits")}>
              <p>{tr("Vous disposez des droits d'accès, de rectification, d'effacement, de portabilité, d'opposition et de limitation, ainsi que du droit de retirer votre consentement à tout moment. La plupart s'exercent directement depuis votre espace :")}</p>
              <dl className="mt-2 grid gap-3">
                <Right title={tr("Accès et portabilité")} path={["Configuration", tr("Mes données"), "Exporter"]}>{tr("Téléchargez l'ensemble de vos données dans un format structuré.")}</Right>
                <Right title={tr("Effacement")} path={["Configuration", tr("Mes données"), "Supprimer mon compte"]}>{tr("Votre compte, vos documents et leur journal sont effacés.")}</Right>
                <Right title={tr("Rectification")} path={["Configuration", "Profil"]}>{tr("Corrigez vos informations, ou écrivez-nous.")}</Right>
                <Right title={tr("Opposition et limitation")}>{tr("Écrivez-nous à")}{" "}<Mail />{" "}{tr("en précisant le traitement concerné.")}</Right>
              </dl>
              <p>
                <Strong>{tr("Vous êtes lecteur d'un document ?")}</Strong>{" "}{tr("Le journal vous concernant est tenu pour le compte du propriétaire du document. Vous pouvez exercer vos droits auprès de lui, ou nous écrire : nous transmettrons votre demande.")}</p>
              <p>{tr("Nous répondons dans un délai d'un mois au plus. Vous pouvez également introduire une réclamation auprès de l'Autorité de Régulation des Télécommunications/TIC de Côte d'Ivoire (ARTCI),")}{" "}<Strong>{tr("artci.ci")}</Strong>.
              </p>
            </Section>

            <Section n={7} id="cookies" title={tr("Cookies et stockage local")}>
              <p>{tr("REVONE n'utilise que des éléments strictement nécessaires à son fonctionnement. Ils ne requièrent donc pas de consentement préalable.")}</p>
              <Table
                head={[tr("Élément"), "Usage"]}
                rows={[
                  ["Cookie de session (HttpOnly)", tr("Maintient votre connexion. Il est inaccessible aux scripts de la page.")],
                  ["Cookie de session de lecture", tr("Propre à chaque lien partagé et limité à ce lien : il permet au lecteur d'afficher le document pendant sa session.")],
                  [tr("Préférence de thème (stockage local)"), tr("Mémorise le thème clair ou sombre choisi.")],
                  [tr("Accord du lecteur (stockage de session)"), tr("Mémorise, le temps de l'onglet, l'accord donné avant l'ouverture d'un document, pour ne pas le redemander.")],
                  [tr("Demande d'accès en cours (stockage local)"), tr("Dans le lecteur, mémorise l'état d'une demande de téléchargement ou d'impression adressée au propriétaire.")],
                  [tr("Accès administrateur (cookie temporaire)"), tr("Pour les administrateurs de la plateforme uniquement.")],
                ]}
              />
              <p><Strong>{tr("Aucun traceur publicitaire")}</Strong>{" "}{tr("ni outil de mesure d'audience tiers n'est utilisé.")}</p>
            </Section>

            <Section n={8} id="securite" title={tr("Sécurité")}>
              <ul className="space-y-2">
                <Li><Strong>{tr("Chiffrement :")}</Strong>{" "}{tr("fichiers chiffrés au repos en AES-256-GCM, une clé par fichier, elle-même protégée par une clé maîtresse ; échanges chiffrés en HTTPS.")}</Li>
                <Li><Strong>{tr("Journal infalsifiable :")}</Strong>{" "}{tr("chaque événement est chaîné au précédent par une empreinte SHA-256, et une empreinte globale est régulièrement publiée hors du serveur. Toute modification ultérieure devient détectable.")}</Li>
                <Li><Strong>{tr("Sauvegardes chiffrées :")}</Strong>{" "}{tr("chiffrées en AES-256-GCM et renouvelées sur 14 jours.")}</Li>
                <Li><Strong>{tr("Comptes :")}</Strong>{" "}{tr("mots de passe hachés (scrypt), session par cookie HttpOnly protégée contre la falsification de requêtes, double authentification disponible, verrouillage temporaire après plusieurs échecs.")}</Li>
                <Li><Strong>{tr("Sessions de lecture :")}</Strong>{" "}{tr("liées à l'appareil qui les a ouvertes et révocables à tout moment par le propriétaire.")}</Li>
              </ul>
            </Section>

            <Section n={9} id="modifications" title={tr("Modifications")}>
              <p>{tr("Cette politique peut évoluer. En cas de changement important, vous serez informé par e-mail ou dans l'application avant son entrée en vigueur. La version en vigueur est toujours disponible sur cette page.")}</p>
            </Section>

            <Section n={10} id="contact" title={tr("Contact")}>
              <p>{tr("Pour toute question ou pour exercer vos droits :")}{" "}<Mail />.</p>
              <p>{tr("Voir aussi les")}{" "}<Link to="/cgu" className="underline underline-offset-4" style={{ color: "var(--gold-dark)" }}>{tr("conditions générales d'utilisation")}</Link>.
              </p>
            </Section>
          </div>
        </div>
      </main>
    </div>
  );
}

function Section({ n, id, title, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-titre`} className="scroll-mt-24 space-y-4">
      <h2 id={`${id}-titre`} className="flex items-baseline gap-3 pb-3 font-display text-[16px] md:text-[18px] uppercase" style={{ color: "var(--text-primary)", borderBottom: "1px solid var(--separator)" }}>
        <span className="text-[13px]" style={{ color: "var(--gold-dark)" }}>{String(n).padStart(2, "0")}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Block({ title, children }) {
  return (
    <div className="rv-card p-5">
      <h3 className="font-display text-[12px] uppercase tracking-[0.1em] mb-3" style={{ color: "var(--gold-dark)" }}>{title}</h3>
      <ul className="space-y-2">{children}</ul>
    </div>
  );
}

function Li({ children }) {
  return (
    <li className="flex items-start gap-3">
      <Diamond size={6} className="mt-[9px]" />
      <span>{children}</span>
    </li>
  );
}

function Strong({ children }) {
  return <strong className="font-semibold" style={{ color: "var(--text-primary)" }}>{children}</strong>;
}

function Mail() {
  return <a href={`mailto:${CONTACT}`} className="font-medium underline underline-offset-4" style={{ color: "var(--gold-dark)" }}>{CONTACT}</a>;
}

// Tableau lisible sur mobile : les lignes deviennent des fiches sous 640 px
function Table({ head, rows }) {
  return (
    <div className="rv-table-wrap">
      <table className="w-full text-start text-[14px]">
        <thead className="hidden sm:table-header-group" style={{ background: "var(--bg-surface)" }}>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-3 font-display text-[11px] uppercase tracking-[0.1em] font-normal" style={{ color: "var(--text-muted)" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="block sm:table-row px-4 py-3 sm:p-0 border-t first:border-t-0 sm:first:border-t" style={{ borderColor: "var(--separator)" }}>
              {r.map((cell, i) => (
                <td key={i} className={`block sm:table-cell sm:px-4 sm:py-3 align-top ${i === 0 ? "font-medium" : "mt-1 sm:mt-0"}`}
                  style={{ color: i === 0 ? "var(--text-primary)" : cell === tr("À préciser") ? "var(--amber)" : "var(--text-secondary)" }}>
                  {i > 0 && <span className="sm:hidden label-tech block mb-0.5">{head[i]}</span>}
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Right({ title, path, children }) {
  return (
    <div className="rv-card p-4">
      <dt className="font-display text-[12px] uppercase tracking-[0.1em]" style={{ color: "var(--text-primary)" }}>{title}</dt>
      <dd className="mt-1.5">
        {path && (
          <span className="flex flex-wrap items-center gap-1 mb-1.5 font-display text-[11px] uppercase tracking-[0.08em]" style={{ color: "var(--gold-dark)" }}>
            {path.map((p, i) => (
              <span key={p} className="inline-flex items-center gap-1">
                {i > 0 && <><ChevronRight size={12} aria-hidden /><span className="sr-only">, </span></>}
                {p}
              </span>
            ))}
          </span>
        )}
        <span>{children}</span>
      </dd>
    </div>
  );
}
