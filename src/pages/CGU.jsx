import { Link } from "react-router-dom";
import { Shield, ArrowLeft, FileText } from "lucide-react";
import Logo from "@/components/revone/Logo";

export default function CGU() {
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
            <FileText size={24} style={{ color: "var(--gold-dark)" }} />
          </div>
          <div className="label-tech mb-3" style={{ color: "var(--text-muted)" }}>◈ DOCUMENT OFFICIEL</div>
          <h1 className="font-display text-[28px]" style={{ color: "var(--text-primary)" }}>
            CONDITIONS GÉNÉRALES D'UTILISATION
          </h1>
          <p className="mt-3 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            Dernière mise à jour : décembre 2026, version 1.1
          </p>
        </div>

        <div className="space-y-8 font-body text-[14px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>

          <Section title="1. PRÉSENTATION DE REVONE">
            <p>
              REVONE est une plateforme de protection, de traçage et de contrôle de documents numériques, conçue et opérée par une startup ivoirienne. Elle permet à ses utilisateurs (ci-après « Utilisateurs ») de protéger leurs fichiers confidentiels par des mécanismes avancés de sécurité numérique, incluant le tatouage numérique (watermark), la combinaison forensique invisible, le contrôle d'accès par lien sécurisé, la détection des tentatives de capture d'écran (avec masquage du document et alerte du propriétaire lorsque c'est techniquement possible), ainsi que la restriction du téléchargement, de l'impression et du copier-coller. Aucun dispositif ne peut empêcher de façon absolue la reproduction d'un contenu affiché à l'écran : ces mécanismes visent la dissuasion, la traçabilité et la preuve.
            </p>
            <p className="mt-3">
              L'utilisation de la plateforme REVONE implique l'acceptation pleine et entière des présentes Conditions Générales d'Utilisation (ci-après « CGU »). Toute personne qui accède à la plateforme, crée un compte ou consulte un document partagé via un lien REVONE est soumise aux présentes CGU.
            </p>
          </Section>

          <Section title="2. ACCÈS AU SERVICE ET CRÉATION DE COMPTE">
            <p>L'accès aux fonctionnalités avancées de REVONE nécessite la création d'un compte personnel. L'Utilisateur s'engage à :</p>
            <ul className="mt-2 space-y-1 list-none">
              <Li>Fournir des informations exactes, complètes et à jour lors de son inscription ;</Li>
              <Li>Maintenir la confidentialité de ses identifiants de connexion ;</Li>
              <Li>Notifier immédiatement REVONE de tout accès non autorisé à son compte ;</Li>
              <Li>Ne pas créer plusieurs comptes pour une même personne physique ou morale ;</Li>
              <Li>Ne pas partager ses accès avec des tiers non autorisés.</Li>
            </ul>
            <p className="mt-3">
              REVONE se réserve le droit de suspendre ou de résilier tout compte en cas de violation des présentes CGU, d'activité suspecte ou d'utilisation abusive du service.
            </p>
          </Section>

          <Section title="3. UTILISATION AUTORISÉE DE LA PLATEFORME">
            <p>L'Utilisateur s'engage à utiliser REVONE exclusivement dans le cadre d'activités légales et dans le respect des droits des tiers. Il est notamment interdit de :</p>
            <ul className="mt-2 space-y-1 list-none">
              <Li>Utiliser la plateforme à des fins de diffusion de contenus illicites, diffamatoires, pornographiques, haineux ou contraires à l'ordre public ;</Li>
              <Li>Porter atteinte aux droits de propriété intellectuelle d'autrui ;</Li>
              <Li>Tenter de contourner les mécanismes de protection mis en place par REVONE ;</Li>
              <Li>Utiliser des outils automatisés (bots, scrapers) pour accéder à la plateforme sans autorisation ;</Li>
              <Li>Partager des documents contenant des données à caractère personnel sans base légale conforme à la loi ivoirienne de protection des données (Loi n° 2013-450 du 19 juin 2013) ;</Li>
              <Li>Faire un usage abusif ou frauduleux des liens sécurisés générés par la plateforme.</Li>
            </ul>
          </Section>

          <Section title="4. PROTECTION DES DOCUMENTS ET RESPONSABILITÉS">
            <p>
              REVONE met à disposition des technologies de protection documentaire à titre d'outil. La plateforme ne peut garantir une protection absolue contre toute tentative de contournement par des moyens techniques sophistiqués en dehors de l'environnement contrôlé de la plateforme.
            </p>
            <p className="mt-3">
              L'Utilisateur reconnaît que :
            </p>
            <ul className="mt-2 space-y-1 list-none">
              <Li>Il est seul responsable des documents qu'il protège et partage via REVONE ;</Li>
              <Li>REVONE ne saurait être tenu responsable des préjudices résultant d'une utilisation inadaptée ou malveillante des liens générés ;</Li>
              <Li>Les journaux d'activité et alertes générés par la plateforme sont fournis à titre informatif et ne constituent pas en eux-mêmes des preuves légales directement opposables à des tiers ;</Li>
              <Li>REVONE agit en tant que sous-traitant au sens de la loi ivoirienne de protection des données personnelles (Loi n° 2013-450 du 19 juin 2013) pour les données des lecteurs collectées via les liens partagés.</Li>
            </ul>
          </Section>

          <Section title="5. WATERMARK ET COMBINAISON FORENSIQUE">
            <p>
              La fonction de tatouage numérique (watermark) applique une marque visuelle sur le document affiché dans le visualiseur sécurisé REVONE : par défaut l'adresse e-mail du lecteur lorsqu'elle est connue, ou un texte choisi par le propriétaire. Cette marque est visible à l'écran mais n'est pas gravée dans le fichier original hébergé. Lorsque le propriétaire autorise le téléchargement ou l'impression, la copie produite porte ce filigrane.
            </p>
            <p className="mt-3">
              La combinaison forensique invisible est une séquence alphanumérique unique générée par fichier et conservée dans la base de données REVONE. Elle constitue une signature numérique propriétaire permettant de relier une copie à son document d'origine en cas de fuite ; le filigrane nominatif, lorsqu'il est activé, permet en outre d'identifier le destinataire.
            </p>
            <p className="mt-3">
              L'Utilisateur reconnaît que ces technologies constituent des outils d'identification et de dissuasion, et s'engage à ne pas les utiliser à des fins de surveillance illicite ou contraire à la vie privée des lecteurs.
            </p>
          </Section>

          <Section title="6. DONNÉES COLLECTÉES SUR LES LECTEURS">
            <p>
              Lorsqu'un lecteur ouvre un document via un lien REVONE, la plateforme collecte automatiquement certaines données techniques à des fins de traçage légal, notamment :
            </p>
            <ul className="mt-2 space-y-1 list-none">
              <Li>Adresse IP et localisation : approximative, déduite de l'adresse IP, ou précise si le lecteur y consent et l'autorise dans son navigateur ;</Li>
              <Li>Type d'appareil, marque, modèle et système d'exploitation ;</Li>
              <Li>Navigateur utilisé ;</Li>
              <Li>Horodatage de chaque consultation ;</Li>
              <Li>Actions autorisées ou bloquées (ouverture, tentatives de capture, de copie, d'impression ou de téléchargement, accès refusé) ;</Li>
              <Li>Adresse e-mail (si fournie lors de la vérification d'identité).</Li>
            </ul>
            <p className="mt-3">
              Ces données sont collectées dans le cadre légal du traçage documentaire professionnel. Avant l'ouverture du document, le lecteur est informé de cette collecte et donne son accord explicite ; la localisation précise n'est utilisée que s'il l'autorise. Pendant la lecture, un bandeau « REVONE : PROTECTION ACTIVE » reste visible dans le visualiseur sécurisé. Le détail des traitements figure dans la politique de confidentialité.
            </p>
          </Section>

          <Section title="7. PROPRIÉTÉ INTELLECTUELLE">
            <p>
              Tous les éléments constitutifs de la plateforme REVONE (logo, design, interface, algorithmes, code source, base de données, marque) sont la propriété exclusive de REVONE et sont protégés par les lois en vigueur sur la propriété intellectuelle.
            </p>
            <p className="mt-3">
              L'Utilisateur conserve l'intégralité des droits de propriété intellectuelle sur les documents qu'il dépose sur la plateforme. REVONE ne revendique aucun droit sur le contenu des fichiers hébergés.
            </p>
          </Section>

          <Section title="8. DISPONIBILITÉ DU SERVICE ET MAINTENANCE">
            <p>
              REVONE s'efforce d'assurer la disponibilité de la plateforme 24h/24 et 7j/7. Toutefois, des interruptions peuvent survenir pour des raisons de maintenance, de mise à jour ou d'incidents techniques. REVONE informera les Utilisateurs dans la mesure du possible des interruptions planifiées.
            </p>
            <p className="mt-3">
              REVONE ne peut être tenu responsable de toute interruption de service, perte de données ou préjudice résultant d'une indisponibilité de la plateforme due à des causes indépendantes de sa volonté (force majeure, défaillance d'infrastructure tiers, etc.).
            </p>
          </Section>

          <Section title="9. RÉSILIATION ET SUPPRESSION DE COMPTE">
            <p>
              L'Utilisateur peut à tout moment supprimer son compte depuis Configuration, Mes données, ou en contactant REVONE. La suppression du compte entraîne la révocation de tous les liens actifs et l'effacement des documents hébergés et de leur journal de consultation ; les sauvegardes chiffrées qui pourraient encore les contenir sont renouvelées sur 14 jours.
            </p>
            <p className="mt-3">
              REVONE se réserve le droit de résilier un compte sans préavis en cas de violation grave des présentes CGU, d'activité frauduleuse ou de mise en danger des systèmes de la plateforme.
            </p>
          </Section>

          <Section title="10. MODIFICATIONS DES CGU">
            <p>
              REVONE se réserve le droit de modifier les présentes CGU à tout moment. Les Utilisateurs seront informés de toute modification substantielle par e-mail ou notification in-app. L'utilisation continue de la plateforme après notification vaut acceptation des nouvelles CGU.
            </p>
          </Section>

          <Section title="11. DROIT APPLICABLE ET JURIDICTION COMPÉTENTE">
            <p>
              Les présentes CGU sont régies par le droit ivoirien. REVONE est une startup de droit ivoirien, immatriculée et opérant en Côte d'Ivoire. Tout litige relatif à l'interprétation ou à l'exécution des présentes CGU sera soumis à la compétence exclusive des tribunaux compétents d'Abidjan, conformément au droit ivoirien. Les utilisateurs résidant hors de Côte d'Ivoire acceptent l'application du droit ivoirien comme droit applicable prioritaire, sans préjudice des dispositions impératives de protection des consommateurs applicables dans leur pays de résidence.
            </p>
          </Section>

          <Section title="12. CONTACT">
            <p>
              Pour toute question relative aux présentes CGU, vous pouvez contacter REVONE à l'adresse suivante :<br />
              <strong style={{ color: "var(--gold-dark)" }}>legal@revone.io</strong>
            </p>
          </Section>

        </div>

        <div className="mt-12 pt-8 text-center" style={{ borderTop: "1px solid var(--rv-border)" }}>
          <div className="flex justify-center mb-4"><Shield size={20} style={{ color: "var(--gold-dark)" }} /></div>
          <p className="font-display text-[11px] uppercase tracking-[0.15em]" style={{ color: "var(--text-muted)" }}>◈ REVONE : PROTECTION DOCUMENTAIRE PROFESSIONNELLE</p>
          <div className="mt-4">
            <Link to="/privacy" className="font-display text-[11px] uppercase tracking-[0.15em] underline" style={{ color: "var(--gold-dark)" }}>
              Voir la Politique de Confidentialité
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