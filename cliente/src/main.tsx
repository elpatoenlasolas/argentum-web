import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// Pages — se van creando a medida que se migra desde cliente/pages/
import PlayPage from './pages/play/PlayPage';
import HomePage from './pages/home/HomePage';
import RegisterPage from './pages/register/RegisterPage';
import CreateCharacterPage from './pages/createCharacter/CreateCharacterPage';

function Placeholder({ name }: { name: string }) {
  return (
    <div style={{ color: '#c9b99a', fontFamily: 'sans-serif', padding: 40 }}>
      <h2 style={{ color: '#d4a84b' }}>{name}</h2>
      <p>En migración...</p>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/play" element={<PlayPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/ranking" element={<Placeholder name="Ranking" />} />
        <Route path="/create-character" element={<CreateCharacterPage />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
