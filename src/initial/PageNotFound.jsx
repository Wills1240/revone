import Logo from '@/initial/Logo';
import BackLink from '@/initial/BackLink';
import { tr } from "@/i18n";

export default function PageNotFound() {
  return (
    <div className="relative min-h-screen flex items-center justify-center px-6 py-24" style={{ background: 'var(--bg-base)' }}>
      <BackLink gutter="px-6" />
      <div className="max-w-md w-full text-center">
        <div className="flex justify-center mb-10"><Logo size={26} to="/" /></div>
        <div className="font-display text-[64px] leading-none" style={{ color: 'var(--gold)' }}>404</div>
        <h1 className="font-display text-[18px] mt-4 mb-2" style={{ color: 'var(--text-primary)' }}>{tr("PAGE INTROUVABLE")}</h1>
        <p className="font-body text-[13px]" style={{ color: 'var(--text-secondary)' }}>{tr("La page")}{" "}<span className="font-mono">{window.location.pathname}</span>{" "}{tr("n'existe pas ou a été déplacée.")}</p>
      </div>
    </div>
  );
}
