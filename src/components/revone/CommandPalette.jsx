// Palette de commandes (Ctrl+K ou Cmd+K) et raccourcis clavier « g + lettre » pour naviguer sans souris.
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { Command } from "cmdk";
import { Search, Plus, Upload, Sun, Moon, LogOut, Download, FileText, Keyboard, ShieldCheck } from "lucide-react";
import { db } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import { ALL_ITEMS } from "@/lib/navigation";

const isTyping = (el) => !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState(null);
  const [search, setSearch] = useState("");
  const navigate = useNavigate();
  const { resolvedTheme, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const gPressed = useRef(0);

  // Ctrl+K / Cmd+K : ouvrir ; « g » puis lettre : aller à une page ; « ? » : aide des raccourcis
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); return; }
      if (open || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "?") { e.preventDefault(); setSearch("raccourci"); setOpen(true); return; }
      if (e.key.toLowerCase() === "g") { gPressed.current = Date.now(); return; }
      if (Date.now() - gPressed.current < 1200) {
        const item = ALL_ITEMS.find((i) => i.key === e.key.toLowerCase());
        gPressed.current = 0;
        if (item) { e.preventDefault(); navigate(item.to); }
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("revone:open-palette", onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("revone:open-palette", onOpen); };
  }, [open, navigate]);

  // Les fichiers ne sont chargés qu'à l'ouverture (recherche instantanée ensuite)
  useEffect(() => {
    if (!open) { setSearch(""); return; }
    let alive = true;
    db.entities.TrackedFile.list("-updated_date", 300).then((f) => { if (alive) setFiles(f); }).catch(() => { if (alive) setFiles([]); });
    return () => { alive = false; };
  }, [open]);

  const go = (fn) => () => { setOpen(false); fn(); };
  const items = useMemo(() => ALL_ITEMS.filter((i) => i.to !== "/admin" || user?.role === "admin"), [user]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[9000] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Palette de commandes">
      <button className="absolute inset-0 rv-backdrop" aria-label="Fermer la palette" onClick={() => setOpen(false)} tabIndex={-1} />
      <Command className="rv-palette relative w-full max-w-xl overflow-hidden" loop
        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); setOpen(false); } }}>
        <div className="flex items-center gap-3 px-4" style={{ borderBottom: "1px solid var(--rv-border)" }}>
          <Search size={16} style={{ color: "var(--text-muted)" }} aria-hidden />
          <Command.Input autoFocus value={search} onValueChange={setSearch} placeholder="Rechercher une page, un fichier, une action…" className="flex-1 h-14 bg-transparent outline-none font-body text-[14px]" style={{ color: "var(--text-primary)" }} />
          <kbd className="rv-kbd">ÉCHAP</kbd>
        </div>
        <Command.List className="max-h-[60vh] overflow-y-auto p-2">
          <Command.Empty className="py-10 text-center font-body text-[13px]" style={{ color: "var(--text-muted)" }}>Aucun résultat.</Command.Empty>

          <Command.Group heading="ACTIONS">
            <PaletteItem icon={Plus} label="Nouvelle protection" hint="Protéger un fichier et créer un lien" onSelect={go(() => navigate("/files?action=protect"))} />
            <PaletteItem icon={Upload} label="Importer un fichier" onSelect={go(() => navigate("/files?action=upload"))} />
            <PaletteItem icon={ShieldCheck} label="Vérifier l'intégrité d'un journal" hint="Rapports" onSelect={go(() => navigate("/reports"))} />
            <PaletteItem icon={resolvedTheme === "dark" ? Sun : Moon} label={resolvedTheme === "dark" ? "Thème clair" : "Thème sombre"} keywords="thème apparence mode sombre clair" onSelect={go(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))} />
            <PaletteItem icon={Download} label="Exporter mes données" keywords="rgpd export" onSelect={go(() => navigate("/settings?section=data"))} />
            <PaletteItem icon={LogOut} label="Se déconnecter" onSelect={go(() => logout(true))} />
          </Command.Group>

          <Command.Group heading="PAGES">
            {items.map((i) => (
              <PaletteItem key={i.to} icon={i.icon} label={i.title || i.short} keywords={`${i.label} ${i.keywords || ""}`} shortcut={`G ${i.key.toUpperCase()}`} onSelect={go(() => navigate(i.to))} />
            ))}
            {user?.role === "admin" && <PaletteItem icon={ShieldCheck} label="Administration" keywords="admin plateforme" onSelect={go(() => navigate("/admin"))} />}
          </Command.Group>

          {files && files.length > 0 && (
            <Command.Group heading="FICHIERS">
              {files.map((f) => (
                <PaletteItem key={f.id} uid={f.id} icon={FileText} label={f.display_name} keywords={`fichier ${f.original_name || ""} ${(f.tags || []).join(" ")}`} onSelect={go(() => navigate(`/files?q=${encodeURIComponent(f.display_name)}`))} />
              ))}
            </Command.Group>
          )}

          <Command.Group heading="RACCOURCIS CLAVIER">
            <PaletteItem icon={Keyboard} label="Ouvrir cette palette" keywords="raccourci clavier" shortcut="CTRL K" onSelect={() => {}} />
            <PaletteItem icon={Keyboard} label="Aller à une page : G puis la lettre indiquée" keywords="raccourci clavier navigation" shortcut="G …" onSelect={() => {}} />
            <PaletteItem icon={Keyboard} label="Afficher les raccourcis" keywords="raccourci clavier aide" shortcut="?" onSelect={() => {}} />
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}

function PaletteItem({ icon: Icon, label, hint, keywords, shortcut, onSelect, uid }) {
  return (
    <Command.Item value={`${label} ${keywords || ""}${uid ? ` #${uid}` : ""}`} onSelect={onSelect} className="rv-palette-item flex items-center gap-3 px-3 py-2.5 cursor-pointer">
      <Icon size={16} style={{ color: "var(--gold-dark)" }} aria-hidden />
      <span className="flex-1 min-w-0 truncate font-body text-[14px]" style={{ color: "var(--text-primary)" }}>{label}</span>
      {hint && <span className="hidden sm:inline font-body text-[12px] truncate" style={{ color: "var(--text-muted)" }}>{hint}</span>}
      {shortcut && <kbd className="rv-kbd">{shortcut}</kbd>}
    </Command.Item>
  );
}
