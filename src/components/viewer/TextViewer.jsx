// Lecteur de texte : lit au plus les 2 premiers Mo (requête partielle), vérifie la réponse du serveur,
// détecte l'encodage (UTF-8 strict, BOM UTF-16, repli Windows-1252) et signale un contenu tronqué.
import { useEffect, useState } from "react";
import { Loader2, AlertTriangle } from "lucide-react";
import { tr } from "@/i18n";

const MAX_BYTES = 2 * 1024 * 1024;
const CODE_EXT = ["json", "xml", "html", "css", "js", "ts", "py", "java", "c", "cpp", "sh"];

function decode(buf) {
  const bytes = new Uint8Array(buf);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  const start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(start)); }
  catch {
    // Contenu tronqué au milieu d'un caractère, ou fichier non UTF-8 : décodage tolérant puis repli Windows-1252
    const lenient = new TextDecoder("utf-8").decode(bytes.subarray(start));
    const broken = (lenient.match(/�/g) || []).length;
    return broken > 4 ? new TextDecoder("windows-1252").decode(bytes) : lenient;
  }
}

export default function TextViewer({ fileUrl, ext }) {
  const [state, setState] = useState({ loading: true, content: "", truncated: false, error: null });

  useEffect(() => {
    const ctrl = new AbortController();
    setState({ loading: true, content: "", truncated: false, error: null });
    (async () => {
      try {
        const res = await fetch(fileUrl, { headers: { Range: `bytes=0-${MAX_BYTES - 1}` }, credentials: "same-origin", signal: ctrl.signal });
        if (!res.ok) throw new Error(res.status === 401 ? tr("Session de lecture expirée : rechargez la page.") : tr("Le document n'a pas pu être chargé (erreur {p0}).", { p0: res.status }));
        const total = Number((res.headers.get("content-range") || "").split("/")[1] || 0);
        const buf = await res.arrayBuffer();
        setState({ loading: false, content: decode(buf), truncated: total > buf.byteLength, error: null });
      } catch (e) {
        if (e.name !== "AbortError") setState({ loading: false, content: "", truncated: false, error: e.message || tr("Le document n'a pas pu être chargé.") });
      }
    })();
    return () => ctrl.abort();
  }, [fileUrl]);

  if (state.loading) return (
    <div className="flex items-center justify-center" style={{ height: "calc(100vh / var(--rv-zoom, 1) - 112px)", background: "var(--viewer-paper)" }} role="status" aria-label={tr("Chargement du document")}>
      <Loader2 size={24} className="animate-spin" style={{ color: "var(--gold)" }} aria-hidden />
    </div>
  );
  if (state.error) return (
    <div className="flex flex-col items-center justify-center gap-3 p-6 text-center" style={{ height: "calc(100vh / var(--rv-zoom, 1) - 112px)", background: "var(--viewer-paper)", color: "#5A5650" }} role="alert">
      <AlertTriangle size={24} style={{ color: "#B03224" }} aria-hidden />
      <p className="font-body text-[14px]">{state.error}</p>
    </div>
  );

  const code = CODE_EXT.includes(ext);
  return (
    <div className="w-full overflow-auto" style={{ height: "calc(100vh / var(--rv-zoom, 1) - 112px)", background: code ? "#141414" : "#FFFFFF" }}>
      {state.truncated && (
        <div className="px-6 py-2 font-display text-[10px] uppercase tracking-[0.15em]" style={{ background: "#F2EDE1", color: "#7D6420", borderBottom: "1px solid rgba(125, 100, 32, 0.12)" }}>{tr("Aperçu des 2 premiers Mo du document")}</div>
      )}
      <pre className="p-6 whitespace-pre-wrap break-words text-[13px] leading-relaxed" style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", color: code ? "#E8E8E8" : "#1A1A1A", userSelect: "none", WebkitUserSelect: "none" }}>
        {state.content}
      </pre>
    </div>
  );
}
