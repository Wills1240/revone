import { tr } from "@/i18n";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

// Retour des pages publiques : toujours en haut à gauche, aligné sur la limite du bloc affiché sous lui.
// La page qui l'accueille doit être en position relative et laisser de la place en haut.
export default function BackLink({ to = "/", children = tr("Retour à l'accueil"), width = "max-w-md", gutter = "px-5 md:px-8" }) {
  return (
    <div className={`absolute top-5 inset-x-0 ${gutter}`}>
      <div className={`w-full mx-auto ${width}`}>
        <Link to={to} className="rv-back">
          <ArrowLeft size={16} aria-hidden /> {children}
        </Link>
      </div>
    </div>
  );
}
