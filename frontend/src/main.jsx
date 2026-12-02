import React from 'react'
import ReactDOM from 'react-dom/client'

function App() {
  return (
    <div style={{ fontFamily: 'sans-serif', padding: '2rem' }}>
      <h1>LeafGuard — Environment Ready</h1>
      <p>Frontend container is running on port 5173.</p>
    </div>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />)
