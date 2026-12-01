import { useEffect, useRef, useState } from "react";
import { ChevronDown, Check } from "lucide-react";

export default function CustomSelect({ label, value, onChange, options, placeholder = "Sélectionner..." }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  // options : chaînes simples ou { value, label }
  const opts = options.map((o) => (typeof o === "object" ? o : { value: o, label: o }));
  const current = opts.find((o) => o.value === value);

  useEffect(() => {
    function onDoc(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="mb-4" ref={ref}>
      {label && <label className="label-tech block mb-2">{label}</label>}
      <div className="relative">
        <button type="button" onClick={() => setOpen((o) => !o)} className="rv-input w-full flex items-center justify-between text-left" style={{ cursor: "pointer" }}>
          <span className="font-body text-[13px] truncate" style={{ color: value ? "var(--text-primary)" : "var(--text-muted)" }}>
            {current ? current.label : (value || placeholder)}
          </span>
          <ChevronDown size={14} style={{ color: "var(--text-muted)", transition: "transform 0.2s", transform: open ? "rotate(180deg)" : "rotate(0deg)" }} />
        </button>
        {open && (
          <div className="absolute z-50 left-0 right-0 mt-1 max-h-64 overflow-y-auto animate-fade-in"
            style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 3, boxShadow: "var(--shadow-md)" }}>
            {opts.map((opt) => {
              const selected = opt.value === value;
              return (
                <button key={opt.value} type="button"
                  onClick={() => { onChange(opt.value); setOpen(false); }}
                  className="w-full flex items-center justify-between px-3 py-2.5 font-body text-[13px] text-left transition-colors"
                  style={{ color: "var(--text-primary)", background: selected ? "var(--gold-subtle)" : "transparent" }}
                  onMouseEnter={(e) => { if (!selected) e.currentTarget.style.background = "var(--bg-hover)"; }}
                  onMouseLeave={(e) => { if (!selected) e.currentTarget.style.background = "transparent"; }}>
                  <span>{opt.label}</span>
                  {selected && <Check size={12} style={{ color: "var(--gold-dark)" }} />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}