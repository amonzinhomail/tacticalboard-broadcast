import { useEffect, useState } from 'react';
import ControlPage from './pages/ControlPage.jsx';
import VmixPage from './pages/VmixPage.jsx';
import LandingPage from './pages/LandingPage.jsx';
import ConfigPage from './pages/ConfigPage.jsx';

function getRoute() {
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (path === '/vmix') return 'vmix';
  if (path === '/control') return 'control';
  if (path === '/config') return 'config';
  return 'landing';
}

export default function App() {
  const [route, setRoute] = useState(getRoute);

  useEffect(() => {
    const onPopState = () => setRoute(getRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (to) => {
    window.history.pushState({}, '', to);
    setRoute(getRoute());
  };

  if (route === 'vmix') {
    return <VmixPage />;
  }
  if (route === 'control') {
    return <ControlPage onNavigate={navigate} />;
  }
  if (route === 'config') {
    return <ConfigPage onNavigate={navigate} />;
  }
  return <LandingPage onNavigate={navigate} />;
}
