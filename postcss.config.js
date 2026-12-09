import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'

// Taille de l'interface (Paramètres, onglet Apparence) : la page entière est agrandie proportionnellement par la
// propriété CSS zoom posée sur <html> (texte, icônes, boutons, cartes, espacements : tout suit le même facteur).
// Voir src/lib/fontScale.js. Deux ajustements rendent ce zoom identique à celui du navigateur :
//  - les longueurs relatives à l'écran (vh, vw...) sont divisées par le facteur, pour mesurer toujours l'écran réel ;
//  - chaque point de rupture responsive est dupliqué pour chaque taille, multiplié par son facteur : la mise en page
//    bascule exactement quand la place réellement disponible l'exige.
const ZOOMS = [['petite', 0.9], ['moyenne', 1.08], ['grande', 1.16], ['tres-grande', 1.26]]
const VIEWPORT_UNIT = /(-?\d*\.?\d+)(dvh|svh|lvh|vh|dvw|svw|lvw|vw|vmin|vmax)\b/g
const HAS_VIEWPORT_UNIT = /\d(dvh|svh|lvh|vh|dvw|svw|lvw|vw|vmin|vmax)\b/
const WIDTH_FEATURE = /\((min|max)-width:\s*(\d*\.?\d+)px\)/g
const HAS_WIDTH_FEATURE = /\((min|max)-width:\s*\d*\.?\d+px\)/

// Préfixe de portée posé sur <html> (qui porte aussi la classe .dark)
function scope(selector, attr) {
  const s = selector.trim()
  const m = /^(html|:root|\.dark)(?=$|[\s.:#[>~+])/.exec(s)
  return m ? m[1] + attr + s.slice(m[1].length) : `:root${attr} ${s}`
}
const scopeRules = (node, attr) => node.walkRules((rule) => {
  if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return
  rule.selectors = rule.selectors.map((sel) => scope(sel, attr))
})

const zoomAware = () => ({
  postcssPlugin: 'revone-zoom',
  Declaration(decl) {
    if (decl.value.includes('--rv-zoom') || !HAS_VIEWPORT_UNIT.test(decl.value)) return
    decl.value = decl.value.replace(VIEWPORT_UNIT, (_, n, unit) => `calc(${n}${unit} / var(--rv-zoom, 1))`)
  },
  OnceExit(root) {
    const medias = []
    root.walkAtRules('media', (at) => { if (HAS_WIDTH_FEATURE.test(at.params)) medias.push(at) })
    for (const at of medias) {
      let anchor = at
      for (const [key, factor] of ZOOMS) {
        const copy = at.clone({ params: at.params.replace(WIDTH_FEATURE, (_, side, n) => `(${side}-width: ${Math.round(parseFloat(n) * factor)}px)`) })
        scopeRules(copy, `[data-zoom="${key}"]`)
        anchor.after(copy)
        anchor = copy
      }
      scopeRules(at, ':not([data-zoom])')
    }
  },
})
zoomAware.postcss = true

export default {
  plugins: [tailwindcss, autoprefixer, zoomAware()],
}
