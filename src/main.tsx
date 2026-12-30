import { isWorkroomCallback } from './workroomCallback';
import { createRoot } from "react-dom/client";
import "./index.css";

const root = createRoot(document.getElementById("root")!);
if (isWorkroomCallback) {
  if (import.meta.env.VITE_WORKROOM_OWNER_PAIRING_ENABLED === 'true'
      && import.meta.env.VITE_WORKROOM_SETTINGS_OAUTH_ENABLED === 'true') {
    void import('./components/settings/WorkroomCallback').then(({WorkroomCallback})=>root.render(<WorkroomCallback />))
      .catch(()=>root.render(<a href="/settings">Could not verify this request. Return to Settings</a>));
  } else root.render(<a href="/settings">Pairing unavailable. Return to Settings</a>);
} else {
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Inter:wght@300;400;500;600&display=swap';
  document.head.append(fonts);
  void Promise.all([import('./App.tsx'), import('./lib/analytics')]).then(([{default: App}, {initializeAnalytics}])=>{
    initializeAnalytics();
    root.render(<App />);
  });
}
