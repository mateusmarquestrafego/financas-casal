import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'

// guarda o código de convite (sobrevive à confirmação de e-mail)
const convite = new URLSearchParams(location.search).get('convite')
if (convite) localStorage.setItem('financas-casal-convite', convite.toUpperCase())

// captura o convite de instalação do Android para usar depois
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__installPrompt = e })

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
