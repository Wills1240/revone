import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, LogIn } from 'lucide-react';
import Logo from '@/components/revone/Logo';
import { BrandOutline, BrandSymbol } from '@/components/landing/BrandMark';
import { tr } from "@/i18n";

export default function PageNotFound() {
  const { pathname } = useLocation();
  return (
    <main className="relative min-h-screen overflow-hidden flex flex-col items-center px-5 py-8" style={{ background: 'var(--bg-base)' }}>
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(45% 40% at 50% 45%, var(--gold-glow), transparent 70%)' }} />
      <BrandOutline className="absolute start-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[640px] h-[640px] max-w-none opacity-50 pointer-events-none" />

      <div className="relative"><Logo size={22} /></div>

      <div className="relative flex-1 flex items-center w-full max-w-lg py-12">
        <div className="w-full text-center">
          <BrandSymbol size={48} className="mx-auto" />
          <p className="mt-8 font-display leading-none" style={{ fontSize: 'clamp(3.5rem, 14vw, 6rem)', color: 'var(--gold-dark)' }} aria-hidden="true">404</p>
          <p className="mt-6 label-tech" style={{ color: 'var(--gold-dark)', fontSize: 11 }}>{tr("Erreur 404")}</p>
          <h1 className="mt-3 font-display text-[22px] md:text-[26px]" style={{ color: 'var(--text-primary)' }}>{tr("PAGE INTROUVABLE")}</h1>
          <p className="mt-4 font-body text-[15px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{tr("L'adresse")}{" "}<span className="font-display text-[13px] break-all px-1.5 py-0.5" style={{ background: 'var(--bg-elevated)', borderRadius: 'var(--r-xs)', color: 'var(--text-primary)' }}>{pathname}</span>{" "}{tr("ne correspond à aucune page. Elle a peut-être été déplacée, ou le lien est incomplet.")}</p>
          <div className="mt-9 flex flex-col sm:flex-row gap-3 justify-center">
            <Link to="/" className="btn-primary inline-flex items-center justify-center gap-2">
              <ArrowLeft size={15} aria-hidden style={{ position: 'relative', zIndex: 1 }} /><span>{tr("Retour à l'accueil")}</span>
            </Link>
            <Link to="/login" className="btn-secondary inline-flex items-center justify-center gap-2">
              <LogIn size={15} aria-hidden />{" "}{tr("Se connecter")}</Link>
          </div>
        </div>
      </div>
    </main>
  );
}
