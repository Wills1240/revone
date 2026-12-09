import { useEffect, useRef, useState } from "react";
import { Loader2, FileWarning } from "lucide-react";
import { tr } from "@/i18n";

// Affiche Word (.docx), Excel (.xlsx/.xls/.ods) et PowerPoint (.pptx) DIRECTEMENT dans le lecteur, sans service externe.
// Le contenu est rendu dans une iframe « sandbox » sans script : un document piégé ne peut rien exécuter.
const H = "calc(100vh / var(--rv-zoom, 1) - 112px)";
const FRAME_CSS = "\n  body{font-family:Calibri,Arial,sans-serif;color:#1a1a1a;margin:0;padding:32px 48px;line-height:1.55;user-select:none;-webkit-user-select:none}\n  img{max-width:100%;height:auto} table{border-collapse:collapse;margin:12px 0} td,th{border:1px solid #cfcfcf;padding:4px 8px;font-size:13px;vertical-align:top}\n  h1,h2,h3{color:#14130f} .sheet-title{font-family:Arial;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#8a6d1f;margin:28px 0 6px}\n";
const frameDoc = (html) => `<!doctype html><html><head><meta charset="utf-8"><style>${FRAME_CSS}</style></head><body>${html}</body></html>`;
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

export default function OfficeViewer({ fileUrl, ext }) {
  const [state, setState] = useState({ status: "loading", html: "", error: "" });
  const pptRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const buf = await (await fetch(fileUrl)).arrayBuffer();
        if (cancelled) return;
        if (ext === "docx") {
          const mammoth = (await import("mammoth")).default || (await import("mammoth"));
          const r = await mammoth.convertToHtml({ arrayBuffer: buf });
          if (!cancelled) setState({ status: "html", html: r.value || `<p>${tr("(Document vide)")}</p>` });
        } else if (["xlsx", "xls", "ods", "csv"].includes(ext)) {
          const XLSX = await import("xlsx");
          const wb = XLSX.read(buf, { type: "array" });
          const html = wb.SheetNames.map((n) => `<div class="sheet-title">Feuille : ${esc(n)}</div>${XLSX.utils.sheet_to_html(wb.Sheets[n], { header: "", footer: "" })}`).join("");
          if (!cancelled) setState({ status: "html", html });
        } else if (ext === "pptx") {
          setState({ status: "pptx" });
          const { init } = await import("pptx-preview");
          await new Promise((r) => requestAnimationFrame(r));
          if (cancelled || !pptRef.current) return;
          pptRef.current.innerHTML = "";
          const w = Math.min(pptRef.current.clientWidth - 32, 1100);
          const viewer = init(pptRef.current, { width: w, height: Math.round(w * 9 / 16) });
          await viewer.preview(buf);
        } else {
          setState({ status: "unsupported" });
        }
      } catch (e) {
        if (!cancelled) setState({ status: "error", error: e?.message || "" });
      }
    })();
    return () => { cancelled = true; };
  }, [fileUrl, ext]);

  if (state.status === "loading") return <div className="flex items-center justify-center" style={{ height: H, background: "#fff" }}><Loader2 size={24} className="animate-spin" style={{ color: "var(--gold)" }} /></div>;
  if (state.status === "html") return <iframe title={tr("Document")} sandbox="" srcDoc={frameDoc(state.html)} className="w-full" style={{ height: H, border: 0, background: "#fff" }} />;
  if (state.status === "pptx") return <div ref={pptRef} className="w-full overflow-auto p-4 flex flex-col items-center gap-4 select-none" style={{ height: H, background: "#f1efe9" }} />;
  return (
    <div className="w-full flex items-center justify-center p-8" style={{ height: H, background: "#fff" }}>
      <div className="max-w-md text-center">
        <FileWarning size={32} className="mx-auto mb-3" style={{ color: "var(--gold)" }} />
        <h2 className="font-display text-[16px] mb-2" style={{ color: "var(--text-primary)" }}>{tr("APERÇU INDISPONIBLE POUR CE FORMAT")}</h2>
        <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
          {state.status === "unsupported" ? tr("Les anciens formats binaires (.doc, .ppt) ne sont pas lisibles dans le navigateur. Enregistrez le document en .docx / .pptx ou en PDF avant de le protéger.") : tr("Ce document n'a pas pu être affiché (fichier protégé par mot de passe ou endommagé).")}
        </p>
      </div>
    </div>
  );
}
