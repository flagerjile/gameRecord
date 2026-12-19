import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import Titlebar from './components/Titlebar'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <div className="window-shell">
      <Titlebar />
      <App />
    </div>
  </React.StrictMode>
)
