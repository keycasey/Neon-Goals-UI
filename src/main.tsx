import { isWorkroomCallback } from './workroomCallback';
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initializeAnalytics } from "./lib/analytics";

const root = createRoot(document.getElementById("root")!);
if (isWorkroomCallback) {
  if (import.meta.env.VITE_WORKROOM_OWNER_PAIRING_ENABLED === 'true') {
    void import('./components/settings/WorkroomCallback').then(({WorkroomCallback})=>root.render(<WorkroomCallback />));
  } else root.render(<a href="/settings">Pairing unavailable. Return to Settings</a>);
} else {
  initializeAnalytics();
  root.render(<App />);
}
