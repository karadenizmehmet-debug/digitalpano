import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './legacy.css'
import { surumIzle } from './lib/surum.js'

document.body.classList.add('disp')
createRoot(document.getElementById('root')).render(<App />)

// Yeni sürüm yayınlanınca panel ve pano ekranı kendini yeniler. Panelde yazı yazılırken beklenir.
const yaziliyor = () => { const e = document.activeElement; return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.isContentEditable) }
surumIzle({ onek: 'main', izin: () => !yaziliyor() })
