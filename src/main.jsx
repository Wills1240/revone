import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'
import { initFontScale } from '@/lib/fontScale'

// Taille de police choisie par l'utilisateur, appliquée avant le premier affichage
initFontScale()

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
