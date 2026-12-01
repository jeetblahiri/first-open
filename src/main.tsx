import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';
import App from './App';
import Presenter from './deck/Presenter';

const presenter = new URLSearchParams(location.search).has('presenter');
createRoot(document.getElementById('root')!).render(
  <StrictMode>{presenter ? <Presenter /> : <App />}</StrictMode>,
);
