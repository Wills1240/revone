// ⚠ À FAIRE AVANT LA MISE EN PRODUCTION : ce texte doit être relu et validé par un juriste
// (loi ivoirienne n° 2013-450 du 19 juin 2013 et, lorsqu'il s'applique, RGPD). Compléter aussi les sous-traitants
// marqués « À préciser » (hébergeur, fournisseur d'e-mails). Les polices sont chargées depuis Google Fonts
// (src/index.css) : ce tiers est déclaré ci-dessous ; à retirer si les polices sont un jour auto-hébergées.
import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ChevronRight, Lock } from "lucide-react";
import Logo from "@/components/revone/Logo";
import { Diamond } from "@/components/landing/BrandMark";

const CONTACT = "privacy@revone.io";
const UPDATED = "1er décembre 2026";
const VERSION = "2.0";

const TOC = [
  { id: "responsable", label: "Responsable du traitement" },
  { id: "donnees", label: "Données traitées" },
  { id: "finalites", label: "Finalités et bases légales" },
  { id: "destinataires", label: "Destinataires et sous-traitants" },
  { id: "conservation", label: "Durées de conservation" },
  { id: "droits", label: "Vos droits" },
  { id: "cookies", label: "Cookies et stockage local" },
  { id: "securite", label: "Sécurité" },
  { id: "modifications", label: "Modifications" },
  { id: "contact", label: "Contact" },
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
      <header className="sticky top-0 z-10" style={{ background: "var(--bg-translucent)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", borderBottom: "1px solid var(--rv-border)" }}>
        <div className="max-w-6xl mx-auto h-16 px-5 md:px-10 flex items-center justify-between">
          <Logo size={20} />
          <Link to="/" className="inline-flex items-center gap-1.5 py-2 font-display text-[11px] uppercase tracking-[0.12em] hover:text-[var(--text-primary)]" style={{ color: "var(--text-secondary)" }}>
            <ArrowLeft size={14} aria-hidden /> Accueil
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 md:px-10 py-12 md:py-16">
        <div className="max-w-3xl">
          <span className="inline-flex items-center justify-center w-12 h-12 mb-6" style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)", borderRadius: 12, color: "var(--gold-dark)" }}>
            <Lock size={21} aria-hidden />
          </span>
          <p className="label-tech mb-3" style={{ color: "var(--gold-dark)", fontSize: 11 }}>◈ Document officiel</p>
          <h1 className="font-display leading-[1.15]" style={{ fontSize: "clamp(1.6rem, 4vw, 2.4rem)", color: "var(--text-primary)" }}>POLITIQUE DE CONFIDENTIALITÉ</h1>
          <p className="mt-3 font-body text-[14px]" style={{ color: "var(--text-muted)" }}>Version {VERSION}, mise à jour le {UPDATED}.</p>

          <div className="mt-8 p-5 md:p-6" style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-strong)", borderRadius: 12 }}>
            <h2 className="font-display text-[13px] uppercase tracking-[0.12em]" style={{ color: "var(--gold-dark)" }}>L'essentiel</h2>
            <ul className="mt-4 space-y-2.5 font-body text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              <Li>Vos documents sont chiffrés au repos, avec une clé propre à chaque fichier.</Li>
              <Li>La consultation d'un document partagé est journalisée pour son propriétaire, après information et accord du lecteur.</Li>
              <Li>La localisation précise d'un lecteur n'est utilisée qu'avec son consentement ; à défaut, elle est approximative.</Li>
              <Li>Aucun traceur publicitaire. Aucune revente de données.</Li>
              <Li>Export et suppression de votre compte en libre-service.</Li>
            </ul>
          </div>
        </div>

        <div className="mt-12 grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          <nav aria-label="Sommaire" className="lg:sticky lg:top-24 self-start">
            <p className="label-tech mb-3">Sommaire</p>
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
            <Section n={1} id="responsable" title="Responsable du traitement">
              <p>
                Le responsable des traitements décrits ici est la startup ivoirienne <Strong>REVONE</Strong>, immatriculée et opérant en Côte d'Ivoire, éditrice de la plateforme accessible à l'adresse <Strong>revone.io</Strong>.
                Pour toute question relative à vos données : <Mail />.
              </p>
              <p>
                Pour le journal de consultation d'un document partagé, REVONE agit pour le compte de l'utilisateur qui partage ce document (le « propriétaire ») : c'est lui qui décide de partager le document et d'en suivre la consultation.
              </p>
            </Section>

            <Section n={2} id="donnees" title="Données traitées">
              <Block title="Votre compte (utilisateurs)">
                <Li>Prénom, nom, adresse e-mail et, si vous l'indiquez, votre entreprise.</Li>
                <Li>Mot de passe, conservé uniquement sous forme d'empreinte (jamais en clair).</Li>
                <Li>Informations de profil que vous choisissez de compléter plus tard (fonction, secteur, pays, par exemple), préférences de notification et paramètres de double authentification.</Li>
                <Li>Date d'acceptation des conditions d'utilisation et dates de connexion.</Li>
              </Block>
              <Block title="Vos documents">
                <Li>Les fichiers que vous importez, chiffrés au repos en AES-256-GCM avec une clé propre à chaque fichier.</Li>
                <Li>Leurs métadonnées (nom, type, taille, empreinte SHA-256 du contenu) et les réglages de protection et de partage que vous définissez.</Li>
              </Block>
              <Block title="Le journal de consultation (lecteurs)">
                <p className="mb-3">Lorsqu'une personne ouvre un document partagé par lien (le « lecteur »), les éléments suivants sont enregistrés :</p>
                <Li>la date et l'heure de chaque événement ;</Li>
                <Li>l'adresse IP ;</Li>
                <Li>la localisation : précise uniquement si le lecteur y consent et l'autorise dans son navigateur, sinon approximative, déduite de l'adresse IP ;</Li>
                <Li>l'appareil et le navigateur (type d'appareil, système, navigateur, langue, fuseau horaire, taille d'écran) ;</Li>
                <Li>les actions autorisées ou bloquées : ouverture, tentative de capture d'écran, de copie, d'impression ou de téléchargement, accès refusé ;</Li>
                <Li>le nom et l'adresse e-mail du lecteur, lorsque le lien les demande.</Li>
                <p className="mt-3">Le lecteur est informé de cette journalisation et donne son accord avant l'ouverture du document.</p>
              </Block>
              <Block title="Vos messages">
                <Li>Nom, adresse e-mail, sujet et contenu des messages envoyés par le formulaire de contact.</Li>
              </Block>
              <Block title="Données techniques de sécurité">
                <Li>Adresse IP et compteurs de tentatives, utilisés pour limiter les abus (tentatives de connexion répétées, par exemple).</Li>
              </Block>
            </Section>

            <Section n={3} id="finalites" title="Finalités et bases légales">
              <Table
                head={["Finalité", "Base légale"]}
                rows={[
                  ["Créer et gérer votre compte, vous authentifier", "Exécution du contrat (conditions d'utilisation)"],
                  ["Héberger, chiffrer et partager vos documents", "Exécution du contrat"],
                  ["Journaliser les consultations, détecter les tentatives de capture et alerter le propriétaire", "Intérêt légitime du propriétaire à protéger ses documents, avec information et accord préalable du lecteur"],
                  ["Localiser précisément le lecteur", "Consentement du lecteur, révocable dans les réglages de son navigateur"],
                  ["Conserver des éléments de preuve en cas de fuite ou de litige", "Intérêt légitime : constatation, exercice ou défense de droits en justice"],
                  ["Sécuriser le service (limitation des tentatives, verrouillage, sauvegardes)", "Intérêt légitime"],
                  ["Répondre à vos messages", "Intérêt légitime, ou mesures précontractuelles à votre demande"],
                  ["Vous adresser des informations commerciales", "Consentement, uniquement si vous l'avez donné"],
                ]}
              />
              <p>Ces traitements s'inscrivent dans le cadre de la loi ivoirienne n° 2013-450 du 19 juin 2013 relative à la protection des données à caractère personnel et, lorsqu'il s'applique, du Règlement général sur la protection des données (RGPD).</p>
            </Section>

            <Section n={4} id="destinataires" title="Destinataires et sous-traitants">
              <p>REVONE ne vend ni ne loue vos données. Elles sont accessibles :</p>
              <ul className="space-y-2">
                <Li>au <Strong>propriétaire du document</Strong>, pour le journal de consultation de ses propres documents ;</Li>
                <Li>aux <Strong>autorités judiciaires ou administratives</Strong>, sur réquisition légale uniquement ;</Li>
                <Li>aux sous-traitants techniques listés ci-dessous, pour ce qui est strictement nécessaire à leur mission.</Li>
              </ul>
              <Table
                head={["Sous-traitant", "Rôle", "Conditions"]}
                rows={[
                  ["Hébergeur", "Hébergement de la plateforme, des fichiers chiffrés et des sauvegardes", "À préciser"],
                  ["Fournisseur d'e-mails", "Envoi des codes de vérification, des alertes et des liens de réinitialisation", "À préciser"],
                  ["ipapi.co", "Localisation approximative à partir de l'adresse IP", "Appelé depuis le navigateur du lecteur, après son consentement"],
                  ["BigDataCloud", "Géocodage inverse : conversion de coordonnées en ville et pays", "Appelé depuis le navigateur du lecteur, après son consentement et son autorisation de localisation"],
                  ["Google Fonts", "Fourniture des polices d'affichage", "Le navigateur contacte les serveurs de Google, qui reçoivent l'adresse IP ; aucun cookie"],
                ]}
              />
              <p>Certains de ces services peuvent traiter des données hors de Côte d'Ivoire. Ces transferts sont encadrés par des garanties appropriées, conformément à la réglementation applicable.</p>
            </Section>

            <Section n={5} id="conservation" title="Durées de conservation">
              <Table
                head={["Données", "Durée"]}
                rows={[
                  ["Compte", "Jusqu'à la suppression du compte"],
                  ["Documents", "Jusqu'à leur suppression par le propriétaire, ou la suppression de son compte"],
                  ["Journal de consultation", "Conservé avec le compte du propriétaire, comme élément de preuve ; effacé à la suppression de ce compte"],
                  ["Sauvegardes chiffrées", "Renouvelées sur 14 jours : une donnée effacée disparaît des sauvegardes au terme de ce cycle"],
                  ["Messages de contact", "Le temps nécessaire au traitement de votre demande"],
                ]}
              />
            </Section>

            <Section n={6} id="droits" title="Vos droits">
              <p>Vous disposez des droits d'accès, de rectification, d'effacement, de portabilité, d'opposition et de limitation, ainsi que du droit de retirer votre consentement à tout moment. La plupart s'exercent directement depuis votre espace :</p>
              <dl className="mt-2 grid gap-3">
                <Right title="Accès et portabilité" path={["Configuration", "Mes données", "Exporter"]}>Téléchargez l'ensemble de vos données dans un format structuré.</Right>
                <Right title="Effacement" path={["Configuration", "Mes données", "Supprimer mon compte"]}>Votre compte, vos documents et leur journal sont effacés.</Right>
                <Right title="Rectification" path={["Configuration", "Profil"]}>Corrigez vos informations, ou écrivez-nous.</Right>
                <Right title="Opposition et limitation">Écrivez-nous à <Mail /> en précisant le traitement concerné.</Right>
              </dl>
              <p>
                <Strong>Vous êtes lecteur d'un document ?</Strong> Le journal vous concernant est tenu pour le compte du propriétaire du document. Vous pouvez exercer vos droits auprès de lui, ou nous écrire : nous transmettrons votre demande.
              </p>
              <p>
                Nous répondons dans un délai d'un mois au plus. Vous pouvez également introduire une réclamation auprès de l'Autorité de Régulation des Télécommunications/TIC de Côte d'Ivoire (ARTCI), <Strong>artci.ci</Strong>.
              </p>
            </Section>

            <Section n={7} id="cookies" title="Cookies et stockage local">
              <p>REVONE n'utilise que des éléments strictement nécessaires à son fonctionnement. Ils ne requièrent donc pas de consentement préalable.</p>
              <Table
                head={["Élément", "Usage"]}
                rows={[
                  ["Cookie de session (HttpOnly)", "Maintient votre connexion. Il est inaccessible aux scripts de la page."],
                  ["Cookie de session de lecture", "Propre à chaque lien partagé et limité à ce lien : il permet au lecteur d'afficher le document pendant sa session."],
                  ["Préférence de thème (stockage local)", "Mémorise le thème clair ou sombre choisi."],
                  ["Accord du lecteur (stockage de session)", "Mémorise, le temps de l'onglet, l'accord donné avant l'ouverture d'un document, pour ne pas le redemander."],
                  ["Demande d'accès en cours (stockage local)", "Dans le lecteur, mémorise l'état d'une demande de téléchargement ou d'impression adressée au propriétaire."],
                  ["Accès administrateur (cookie temporaire)", "Pour les administrateurs de la plateforme uniquement."],
                ]}
              />
              <p><Strong>Aucun traceur publicitaire</Strong> ni outil de mesure d'audience tiers n'est utilisé.</p>
            </Section>

            <Section n={8} id="securite" title="Sécurité">
              <ul className="space-y-2">
                <Li><Strong>Chiffrement :</Strong> fichiers chiffrés au repos en AES-256-GCM, une clé par fichier, elle-même protégée par une clé maîtresse ; échanges chiffrés en HTTPS.</Li>
                <Li><Strong>Journal infalsifiable :</Strong> chaque événement est chaîné au précédent par une empreinte SHA-256, et une empreinte globale est régulièrement publiée hors du serveur. Toute modification ultérieure devient détectable.</Li>
                <Li><Strong>Sauvegardes chiffrées :</Strong> chiffrées en AES-256-GCM et renouvelées sur 14 jours.</Li>
                <Li><Strong>Comptes :</Strong> mots de passe hachés (scrypt), session par cookie HttpOnly protégée contre la falsification de requêtes, double authentification disponible, verrouillage temporaire après plusieurs échecs.</Li>
                <Li><Strong>Sessions de lecture :</Strong> liées à l'appareil qui les a ouvertes et révocables à tout moment par le propriétaire.</Li>
              </ul>
            </Section>

            <Section n={9} id="modifications" title="Modifications">
              <p>Cette politique peut évoluer. En cas de changement important, vous serez informé par e-mail ou dans l'application avant son entrée en vigueur. La version en vigueur est toujours disponible sur cette page.</p>
            </Section>

            <Section n={10} id="contact" title="Contact">
              <p>Pour toute question ou pour exercer vos droits : <Mail />.</p>
              <p>
                Voir aussi les <Link to="/cgu" className="underline underline-offset-4" style={{ color: "var(--gold-dark)" }}>conditions générales d'utilisation</Link>.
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
      <h2 id={`${id}-titre`} className="flex items-baseline gap-3 pb-3 font-display text-[16px] md:text-[18px] uppercase" style={{ color: "var(--text-primary)", borderBottom: "1px solid var(--rv-border)" }}>
        <span className="text-[13px]" style={{ color: "var(--gold-dark)" }}>{String(n).padStart(2, "0")}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Block({ title, children }) {
  return (
    <div className="p-5" style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 10 }}>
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
    <div className="overflow-hidden" style={{ border: "1px solid var(--rv-border)", borderRadius: 10 }}>
      <table className="w-full text-left text-[14px]">
        <thead className="hidden sm:table-header-group" style={{ background: "var(--bg-elevated)" }}>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-3 font-display text-[11px] uppercase tracking-[0.1em] font-normal" style={{ color: "var(--text-muted)" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="block sm:table-row px-4 py-3 sm:p-0 border-t first:border-t-0 sm:first:border-t" style={{ borderColor: "var(--rv-border)" }}>
              {r.map((cell, i) => (
                <td key={i} className={`block sm:table-cell sm:px-4 sm:py-3 align-top ${i === 0 ? "font-medium" : "mt-1 sm:mt-0"}`}
                  style={{ color: i === 0 ? "var(--text-primary)" : cell === "À préciser" ? "var(--amber)" : "var(--text-secondary)" }}>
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
    <div className="p-4" style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 10 }}>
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
