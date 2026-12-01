import { Link } from 'react-router-dom';
import Logo from '@/components/revone/Logo';

export default function PageNotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ background: 'var(--bg-base)' }}>
      <div className="max-w-md w-full text-center">
        <div className="flex justify-center mb-10"><Logo size={26} to="/" /></div>
        <div className="font-display text-[64px] leading-none" style={{ color: 'var(--gold)' }}>404</div>
        <h1 className="font-display text-[18px] mt-4 mb-2" style={{ color: 'var(--text-primary)' }}>PAGE INTROUVABLE</h1>
        <p className="font-body text-[13px] mb-8" style={{ color: 'var(--text-secondary)' }}>
          La page <span className="font-mono">{window.location.pathname}</span> n'existe pas ou a été déplacée.
        </p>
        <Link to="/" className="btn-primary inline-flex items-center gap-2"><span>RETOUR À L'ACCUEIL</span></Link>
      </div>
    </div>
  );
}
