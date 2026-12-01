import { Link } from "react-router-dom";
import { Shield, ArrowLeft, Lock } from "lucide-react";
import Logo from "@/components/revone/Logo";

export default function Privacy() {
  return (
    <div className="min-h-screen" style={{ background: "var(--bg-base)" }}>
      {/* Header */}
      <header className="sticky top-0 z-10 px-6 py-4 flex items-center justify-between"
        style={{ background: "var(--bg-elevated)", borderBottom: "1px solid var(--rv-border)" }}>
        <Logo size={22} to="/" />
        <Link to="/register" className="inline-flex items-center gap-2 font-display text-[11px] uppercase tracking-[0.15em]"
          style={{ color: "var(--text-muted)" }}>
          <ArrowLeft size={13} /> RETOUR
        </Link>
      </header>

      <div className="max-w-3xl mx-auto px-6 py-12">
        {/* Titre */}
        <div className="mb-10 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full mb-5"
            style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)" }}>
            <Lock size={24} style={{ color: "var(--gold-dark)" }} />
          </div>
          <div className="label-tech mb-3" style={{ color: "var(--text-muted)" }}>◈ DOCUMENT OFFICIEL</div>
          <h1 className="font-display text-[28px]" style={{ color: "var(--text-primary)" }}>
            POLITIQUE DE CONFIDENTIALITÉ
          </h1>
          <p className="mt-3 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            Dernière mise à jour : Juin 2026 — Version 1.0
          </p>
        </div>

        <div className="space-y-8 font-body text-[14px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>

          <Section title="1. RESPONSABLE DU TRAITEMENT">
            <p>
              Le responsable du traitement des données personnelles collectées via la plateforme REVONE est la startup ivoirienne REVONE, immatriculée et opérant en Côte d'Ivoire, accessible à l'adresse <strong style={{ color: "var(--text-primary)" }}>revone.io</strong>. Pour toute question relative à la protection de vos données, contactez-nous à : <strong style={{ color: "var(--gold-dark)" }}>privacy@revone.io</strong>
            </p>
          </Section>

          <Section title="2. DONNÉES COLLECTÉES ET FINALITÉS">
            <p>REVONE collecte les catégories de données suivantes :</p>

            <div className="mt-4 space-y-4">
              <DataBlock title="Données d'inscription (Utilisateurs)" items={[
                "Nom, prénom, adresse e-mail professionnelle — pour la création et la gestion du compte",
                "Entreprise, secteur d'activité, pays, rôle — pour la personnalisation du service",
                "Mot de passe haché (jamais stocké en clair) — pour l'authentification",
                "Données d'usage du service — pour l'amélioration continue de la plateforme",
              ]} />

              <DataBlock title="Données de traçage documentaire (Lecteurs)" items={[
                "Adresse IP — pour la localisation géographique et la sécurité",
                "Pays, ville — pour la cartographie d'accès",
                "Type d'appareil, marque, modèle, système d'exploitation — pour l'identification forensique",
                "Navigateur web — pour le diagnostic technique",
                "Adresse e-mail (si fournie) — pour la vérification d'identité",
                "Horodatage des accès — pour le journal d'activité légal",
                "Événements de sécurité (tentatives de capture, copie, impression) — pour la protection documentaire",
              ]} />

              <DataBlock title="Données techniques" items={[
                "Cookies de session — pour maintenir la connexion de l'Utilisateur",
                "Journaux de connexion — pour la sécurité et la prévention des fraudes",
                "Métadonnées des fichiers hébergés — pour la gestion documentaire",
              ]} />
            </div>
          </Section>

          <Section title="3. BASES LÉGALES DES TRAITEMENTS">
            <p>Les traitements de données opérés par REVONE reposent sur les bases légales suivantes :</p>
            <ul className="mt-2 space-y-2 list-none">
              <Li><strong>Exécution contractuelle :</strong> traitement des données nécessaires à la fourniture du service (compte, protection de documents, liens sécurisés)</Li>
              <Li><strong>Intérêt légitime :</strong> traçage documentaire à des fins de protection des droits de propriété intellectuelle des Utilisateurs et détection des comportements malveillants</Li>
              <Li><strong>Consentement :</strong> communications marketing (uniquement si l'Utilisateur a coché la case correspondante à l'inscription)</Li>
              <Li><strong>Obligation légale :</strong> conservation des journaux d'activité conformément aux obligations légales applicables</Li>
            </ul>
          </Section>

          <Section title="4. INFORMATION DES LECTEURS">
            <p>
              Toute personne consultant un document via un lien REVONE (ci-après « Lecteur ») est informée de la collecte de données par un bandeau visible dans l'interface du visualiseur sécurisé (« ◈ REVONE — PROTECTION ACTIVE »). En accédant au document partagé, le Lecteur reconnaît et accepte que ses données de connexion soient collectées dans le cadre de la protection légitime des droits du propriétaire du document.
            </p>
            <p className="mt-3">
              Les données collectées sur les Lecteurs sont accessibles exclusivement au propriétaire du document (l'Utilisateur REVONE qui a généré le lien), dans le cadre de son espace de contrôle sécurisé. REVONE n'exploite pas ces données à des fins commerciales tierces.
            </p>
          </Section>

          <Section title="5. DURÉE DE CONSERVATION">
            <ul className="space-y-1 list-none">
              <Li>Données de compte : conservées pendant toute la durée d'activité du compte + 3 ans après sa clôture</Li>
              <Li>Journaux d'activité et événements de traçage : conservés 5 ans à des fins probatoires</Li>
              <Li>Données des Lecteurs (IP, géolocalisation) : conservées 12 mois, puis anonymisées</Li>
              <Li>Fichiers hébergés : conservés jusqu'à suppression par l'Utilisateur ou clôture du compte</Li>
              <Li>Données de facturation : 10 ans conformément aux obligations comptables légales</Li>
            </ul>
          </Section>

          <Section title="6. PARTAGE DES DONNÉES">
            <p>REVONE ne vend ni ne loue vos données personnelles à des tiers. Les données peuvent être partagées avec :</p>
            <ul className="mt-2 space-y-1 list-none">
              <Li><strong>Prestataires techniques</strong> (hébergement cloud, infrastructure) — dans le cadre de contrats de sous-traitance conformes à la loi ivoirienne de protection des données</Li>
              <Li><strong>Autorités judiciaires ou administratives</strong> — sur réquisition légale et dans les limites des obligations légales applicables</Li>
              <Li><strong>Utilisateurs propriétaires du document</strong> — pour les données de traçage relatives à leurs propres documents</Li>
            </ul>
            <p className="mt-3">
              Tout transfert de données hors de la Côte d'Ivoire est encadré par des garanties appropriées conformément à la loi ivoirienne de protection des données personnelles (Loi n° 2013-450 du 19 juin 2013) et aux dispositions applicables dans le pays de destination.
            </p>
          </Section>

          <Section title="7. SÉCURITÉ DES DONNÉES">
            <p>
              REVONE met en œuvre des mesures techniques et organisationnelles appropriées pour protéger vos données contre tout accès non autorisé, divulgation, altération ou destruction :
            </p>
            <ul className="mt-2 space-y-1 list-none">
              <Li>Chiffrement des données en transit (HTTPS/TLS)</Li>
              <Li>Hachage irréversible des mots de passe (bcrypt)</Li>
              <Li>Accès aux données restreint au personnel habilité</Li>
              <Li>Authentification à deux facteurs disponible pour les comptes Utilisateurs</Li>
              <Li>Journalisation des accès aux données sensibles</Li>
              <Li>Audits de sécurité réguliers</Li>
            </ul>
          </Section>

          <Section title="8. VOS DROITS">
            <p>Conformément à la loi ivoirienne n° 2013-450 du 19 juin 2013 relative à la protection des données personnelles et aux lois applicables, vous disposez des droits suivants :</p>
            <ul className="mt-2 space-y-1 list-none">
              <Li><strong>Droit d'accès :</strong> obtenir une copie des données vous concernant</Li>
              <Li><strong>Droit de rectification :</strong> corriger des données inexactes</Li>
              <Li><strong>Droit à l'effacement :</strong> demander la suppression de vos données (sous réserve des obligations légales de conservation)</Li>
              <Li><strong>Droit à la portabilité :</strong> recevoir vos données dans un format structuré et lisible</Li>
              <Li><strong>Droit d'opposition :</strong> vous opposer au traitement de vos données fondé sur l'intérêt légitime</Li>
              <Li><strong>Droit de limitation :</strong> demander la suspension temporaire d'un traitement</Li>
              <Li><strong>Droit de retrait du consentement :</strong> applicable aux traitements fondés sur le consentement (ex : communications marketing)</Li>
            </ul>
            <p className="mt-3">
              Pour exercer vos droits, contactez-nous à : <strong style={{ color: "var(--gold-dark)" }}>privacy@revone.io</strong><br />
              Vous avez également le droit d'introduire une réclamation auprès de l'Autorité de Régulation des Télécommunications/TIC de Côte d'Ivoire (ARTCI) — <strong>artci.ci</strong>.
            </p>
          </Section>

          <Section title="9. COOKIES ET TECHNOLOGIES SIMILAIRES">
            <p>
              REVONE utilise des cookies strictement nécessaires au fonctionnement de la plateforme (session d'authentification, préférences d'interface). Aucun cookie publicitaire ou de traçage tiers n'est utilisé sans votre consentement explicite.
            </p>
            <p className="mt-3">
              Vous pouvez configurer votre navigateur pour refuser les cookies, ce qui peut cependant affecter certaines fonctionnalités de la plateforme.
            </p>
          </Section>

          <Section title="10. MODIFICATIONS DE LA POLITIQUE DE CONFIDENTIALITÉ">
            <p>
              REVONE se réserve le droit de modifier la présente politique à tout moment. En cas de modification substantielle, les Utilisateurs seront notifiés par e-mail au moins 30 jours avant l'entrée en vigueur des changements. La version en vigueur est toujours accessible sur la plateforme.
            </p>
          </Section>

          <Section title="11. CONTACT DPO">
            <p>
              Pour toute question relative à la protection de vos données ou pour exercer vos droits :<br />
              <strong style={{ color: "var(--gold-dark)" }}>privacy@revone.io</strong><br />
              Délai de réponse : 30 jours maximum conformément à la loi ivoirienne de protection des données personnelles.
            </p>
          </Section>

        </div>

        <div className="mt-12 pt-8 text-center" style={{ borderTop: "1px solid var(--rv-border)" }}>
          <div className="flex justify-center mb-4"><Shield size={20} style={{ color: "var(--gold-dark)" }} /></div>
          <p className="font-display text-[11px] uppercase tracking-[0.15em]" style={{ color: "var(--text-muted)" }}>◈ REVONE — PROTECTION DOCUMENTAIRE PROFESSIONNELLE</p>
          <div className="mt-4">
            <Link to="/cgu" className="font-display text-[11px] uppercase tracking-[0.15em] underline" style={{ color: "var(--gold-dark)" }}>
              Voir les Conditions Générales d'Utilisation →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <h2 className="font-display text-[15px] uppercase tracking-[0.08em] mb-3 pb-2"
        style={{ color: "var(--text-primary)", borderBottom: "1px solid var(--rv-border)" }}>
        {title}
      </h2>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function Li({ children }) {
  return (
    <li className="flex items-start gap-2">
      <span className="mt-1.5 flex-shrink-0" style={{ width: 4, height: 4, borderRadius: 2, background: "var(--gold)", display: "inline-block" }} />
      <span>{children}</span>
    </li>
  );
}

function DataBlock({ title, items }) {
  return (
    <div className="p-4 rounded" style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)" }}>
      <div className="label-tech mb-2" style={{ color: "var(--gold-dark)" }}>◈ {title}</div>
      <ul className="space-y-1 list-none">
        {items.map((item, i) => <Li key={i}>{item}</Li>)}
      </ul>
    </div>
  );
}