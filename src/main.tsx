import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

try {
  sessionStorage.removeItem("upsell_funnel_order");
  sessionStorage.removeItem("painel_auth_v2");
} catch { /* O navegador pode bloquear o armazenamento da sessão. */ }

createRoot(document.getElementById("root")!).render(<App />);
