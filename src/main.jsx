import React from 'react'
import ReactDOM from 'react-dom/client'
import '@/index.css'
import { initFontScale } from '@/lib/fontScale'
import { startViewerPrefetch } from '@/lib/viewerPrefetch'
import { loadLocale } from '@/i18n'

// Taille de police choisie par l'utilisateur, appliquée avant le premier affichage
initFontScale()

// Lien de partage : les informations du lien se chargent tout de suite, en parallèle du reste
const isViewer = window.location.pathname.startsWith('/v/')
if (isViewer) startViewerPrefetch()

// La langue est chargée avant l'application : tous les textes sortent traduits dès le premier affichage
loadLocale().then(async () => {
  // Sur un lien de partage, le lecteur est téléchargé en même temps que l'application
  const [{ default: App }] = await Promise.all([import('@/App.jsx'), isViewer ? import('@/pages/SecureViewer') : null])
  ReactDOM.createRoot(document.getElementById('root')).render(<App />)
})
