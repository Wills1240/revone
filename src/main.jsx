import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'
import { initFontScale } from '@/lib/fontScale'
import { startViewerPrefetch } from '@/lib/viewerPrefetch'
import { preloadViewer } from '@/App.jsx'

// Taille de police choisie par l'utilisateur, appliquée avant le premier affichage
initFontScale()

// Lien de partage : lecteur et informations du lien se chargent tout de suite, en parallèle
if (window.location.pathname.startsWith('/v/')) { startViewerPrefetch(); preloadViewer(); }

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
