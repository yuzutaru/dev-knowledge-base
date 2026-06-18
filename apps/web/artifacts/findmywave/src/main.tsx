import { createRoot } from "react-dom/client";
import { setAuthTokenProvider, setTokenRefresher } from "@workspace/api-client-react";
import { supabase } from "./lib/supabase";
import { emitSessionExpired } from "./lib/session-expired-event";
import App from "./App";
import "./i18n";
import "./index.css";

setAuthTokenProvider(async () => {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token;
});

setTokenRefresher(async () => {
  try {
    const { data, error } = await supabase.auth.refreshSession();

    if (error || !data.session) {
      // Refresh token is invalid/expired → trigger session-expired dialog
      emitSessionExpired();
      return null;
    }

    return data.session.access_token;
  } catch {
    emitSessionExpired();
    return null;
  }
});

createRoot(document.getElementById("root")!).render(<App />);
