import { db } from '@/api/client';

import { useRef, useState, useEffect } from "react";
import { Upload, Loader2, CheckCircle2, AlertTriangle, Shield } from "lucide-react";
import { toast } from "sonner";

import JSZip from "jszip";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";

export default function Forensic() {
  const [mode, setMode] = useState("stego");
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState(null);
  const [stego, setStego] = useState(null);
  const [scanError, setScanError] = useState(null);
  const inputRef = useRef(null);
  const { me, sharedFileMap } = useCollaboratorFiles();

  async function handleFile(file) {
    setScanning(true); setResult(null); setStego(null); setScanError(null);
    try {
      await scanStego(file);
    } catch (err) {
      console.error("Forensic scan error:", err);
      setScanError(err.message || "Erreur lors de l'analyse du fichier.");
      toast.error("Erreur lors de l'analyse");
    }
    setScanning(false);
  }

  async function scanStego(file) {
    const name = file.name;
    const ext = (name.split(".").pop() || "").toLowerCase();
    let combined = "";
    const RVN_REGEX = /\[RVN:([A-Za-z0-9@#$%&*+=?]{4,20})\]/;

    function unescapeXml(s) {
      return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    }

    // 1. Recherche brute dans les octets du fichier
    const buf = await file.arrayBuffer();
    const rawText = new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(buf));
    const m1 = rawText.match(RVN_REGEX);
    if (m1 && m1[1]) combined = m1[1];

    // 1b. Recherche hex-encoded (PDF metadata stores strings as UTF-16BE hex)
    if (!combined) {
      const hexRegex = /005B00520056004E003A([0-9A-Fa-f]{8,48})005D/i;
      const m1b = rawText.match(hexRegex);
      if (m1b && m1b[1]) {
        let decoded = "";
        const hex = m1b[1].replace(/\s/g, "");
        for (let i = 0; i < hex.length; i += 4) {
          const code = parseInt(hex.substr(i, 4), 16);
          if (code > 0) decoded += String.fromCharCode(code);
        }
        if (decoded.length >= 4) combined = decoded;
      }
    }

    // 2. Si pas trouvé et format Office Open XML (docx/xlsx/pptx),
    //    le contenu ZIP est compressé — il faut l'extraire avec JSZip
    if (!combined && ["docx", "xlsx", "pptx"].includes(ext)) {
      try {
        const zip = await JSZip.loadAsync(buf);

        // Couche 1: fichier texte brut docProps/rvn.txt
        const rvnFile = zip.file("docProps/rvn.txt");
        if (rvnFile) {
          const raw = await rvnFile.async("string");
          const m2 = raw.match(RVN_REGEX);
          if (m2 && m2[1]) combined = m2[1];
        }

        // Couche 2: docProps/core.xml
        if (!combined) {
          const coreFile = zip.file("docProps/core.xml");
          if (coreFile) {
            const coreXml = unescapeXml(await coreFile.async("string"));
            const m3 = coreXml.match(RVN_REGEX);
            if (m3 && m3[1]) combined = m3[1];
          }
        }
      } catch (e) {
        console.error("JSZip extraction error:", e);
      }
    }

    // 3. Correspondance avec la base de fichiers protégés
    //    Fetch files directly here so we always have fresh data,
    //    independent of whether the hook has finished loading.
    const files = await db.entities.TrackedFile.list("-created_date");
    let match = null;
    if (combined.length >= 4) {
      for (const c of files) {
        const ref = c.steg_sequence || "";
        if (!ref) continue;
        if (ref === combined || ref.startsWith(combined) || combined.startsWith(ref)) {
          const collab = sharedFileMap[c.id];
          const isOwner = !c.created_by_id || c.created_by_id === me?.id || c.created_by_id === me?.email;
          const canView = isOwner || !collab || (collab.permissions?.can_view_combination !== false);
          match = {
            file_id: c.id,
            display_name: canView ? c.display_name : "Document protégé",
            reference: canView ? ref : ref.replace(/./g, "•"),
            permissionDenied: !canView,
          };
          break;
        }
      }
    }

    setStego({ name: file.name, type: ext.toUpperCase(), extracted: combined ? [combined] : [], match, completed: true });
    toast.success(match ? "Combinaison authentifiée" : "Extraction terminée");
  }

  const acceptTypes = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.gif,.bmp,.svg,.txt,.md,.html,.xml,.csv,.rtf,.ppt,.pptx,.odt,.odp,.ods";

  return (
    <div className="space-y-6">
      <div>
        <p className="label-tech mb-2">◈ ESPACE COMBINAISON</p>
        <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>ANALYSE DE COMBINAISON</h1>
        <p className="font-body text-[13px] mt-2 max-w-2xl" style={{ color: "var(--text-secondary)" }}>
          Vérifiez l'origine d'un document suspect : extraction et authentification de la combinaison invisible gravée dans chaque copie protégée.
        </p>
      </div>

      {/* Sélection du mode */}
      <div className="flex gap-2 flex-wrap">
        <ModeBtn active={mode === "stego"} onClick={() => { setMode("stego"); setResult(null); setStego(null); setScanError(null); }} icon={<Shield size={14} />} label="COMBINAISON INVISIBLE" />
      </div>

      {/* Zone de dépôt */}
      <div onClick={() => inputRef.current?.click()} onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
        className="rv-card p-6 md:p-10 text-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]" style={{ border: "2px dashed var(--rv-border)" }}>
        <input ref={inputRef} type="file" accept={acceptTypes} className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
        {scanning ? (
          <><Loader2 size={36} className="animate-spin mx-auto mb-3" style={{ color: "var(--gold)" }} />
          <p className="label-tech">◈ EXTRACTION DE LA COMBINAISON EN COURS...</p></>
        ) : (
          <><Upload size={36} className="mx-auto mb-3" style={{ color: "var(--text-muted)" }} />
          <p className="font-display text-[14px] mb-1" style={{ color: "var(--text-primary)" }}>GLISSER UN DOCUMENT SUSPECT</p>
          <p className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>PDF, Word, Excel, images, et autres formats supportés</p>
        </>)}
      </div>

      {/* Erreur de scan */}
      {scanError && (
        <div className="rv-card p-4 flex items-center gap-3" style={{ background: "var(--crimson-bg)", border: "1px solid var(--crimson)" }}>
          <AlertTriangle size={18} style={{ color: "var(--crimson)" }} />
          <div>
            <div className="font-display text-[12px]" style={{ color: "var(--crimson)" }}>ERREUR D'ANALYSE</div>
            <div className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{scanError}</div>
          </div>
        </div>
      )}

      {/* Résultat combinaison invisible */}
      {stego && mode === "stego" && (
        <div className="rv-card p-4 md:p-6 animate-fade-in">
          <div className="flex items-center gap-3 pb-4 mb-4" style={{ borderBottom: "1px solid var(--rv-border)" }}>
            <Shield size={24} style={{ color: stego.match ? "var(--gold-dark)" : "var(--text-muted)" }} />
            <div>
              <p className="font-display text-[16px]" style={{ color: "var(--text-primary)" }}>
                {stego.match ? "PROPRIÉTÉ AUTHENTIFIÉE" : (stego.extracted.length > 0 ? "COMBINAISON EXTRAITE — PAS DE CORRESPONDANCE" : "AUCUNE COMBINAISON DÉTECTÉE")}
              </p>
              <p className="label-tech" style={{ color: "var(--text-muted)" }}>
                Type : {stego.type} · {stego.extracted.join("").length}/12 caractères révélés
              </p>
            </div>
          </div>

          {/* Affichage des 12 cases */}
          <div className="grid grid-cols-12 gap-1 md:gap-2 mb-4">
            {Array.from({ length: 12 }).map((_, i) => {
              const ch = stego.extracted.join("")[i];
              return (
                <div key={i} className="aspect-square flex items-center justify-center font-mono text-[18px]"
                  style={{ background: ch ? "var(--gold-subtle)" : "var(--bg-elevated)", border: `1px solid ${ch ? "var(--gold)" : "var(--rv-border)"}`, color: ch ? "var(--text-primary)" : "var(--text-muted)", borderRadius: 3 }}>
                  {ch || "·"}
                </div>
              );
            })}
          </div>

          {stego.match && (
            <div className="p-4 mt-2" style={{ background: "var(--gold-subtle)", border: "1px solid var(--gold)", borderRadius: 4 }}>
              <p className="label-tech mb-1" style={{ color: "var(--gold-dark)" }}>◈ DOCUMENT ORIGINE</p>
              <p className="font-display text-[14px]" style={{ color: "var(--text-primary)" }}>{stego.match.display_name}</p>
              {!stego.match.permissionDenied && (
                <p className="font-mono text-[11px] mt-2" style={{ color: "var(--text-secondary)" }}>Référence : {stego.match.reference}</p>
              )}
              {stego.match.permissionDenied && (
                <p className="font-body text-[11px] mt-2" style={{ color: "var(--text-muted)" }}>
                  Vous n'avez pas l'autorisation de consulter la combinaison de ce document.
                </p>
              )}
            </div>
          )}

          {stego.extracted.length > 0 && !stego.match && (
            <div className="p-4 mt-2" style={{ background: "var(--amber-bg)", border: "1px solid var(--amber)", borderRadius: 4 }}>
              <p className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
                Une combinaison a été extraite mais ne correspond à aucun de vos documents protégés. Ce fichier n'appartient pas à votre inventaire ou a été modifié.
              </p>
            </div>
          )}

          <p className="mt-4 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
            Les caractères apparaissent dans l'ordre de détection. Quand la combinaison correspond à un de vos documents protégés, la propriété intellectuelle est prouvée.
          </p>
        </div>
      )}
    </div>
  );
}

function ModeBtn({ active, onClick, icon, label }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-2 px-4 py-2 font-display text-[11px] uppercase tracking-[0.15em]"
      style={{ background: active ? "var(--gold-subtle)" : "var(--bg-input)", border: `1px solid ${active ? "var(--gold)" : "var(--border-input)"}`, color: active ? "var(--gold-dark)" : "var(--text-secondary)", borderRadius: 3 }}>
      {icon} {label}
    </button>
  );
}