// src/lib/useCamera.js
// Caméra connectée dans « Mes équipements », pour le diagnostic : null, ou une fonction qui lui demande une photo
// (api/objets.js) et renvoie { photo, prise } (prise : date donnée par la marque, sinon null)
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@clerk/clerk-react";
import { t, tMessage } from "./langue";

export function useCamera(actif) {
  const { getToken } = useAuth();
  const [connectee, setConnectee] = useState(false);

  const appel = useCallback(async (adresse, corps) => fetch(`/api/objets${adresse}`, { ...(corps ? { method:"POST", body: JSON.stringify(corps) } : {}),
    headers: { "Content-Type":"application/json", Authorization:`Bearer ${await getToken()}` } }), [getToken]);

  useEffect(() => {
    if (actif) appel("?liste=1").then(r => r.json()).then(d => setConnectee(Boolean(d.equipements?.some(e => e.type === "camera")))).catch(() => {});
  }, [actif, appel]);

  const demander = useCallback(async () => {
    const r = await appel("", { action:"photo" });
    if (!r.ok) throw new Error(tMessage((await r.json().catch(() => ({}))).error) || t("Erreur serveur"));
    return { photo: await r.blob(), prise: r.headers.get("Last-Modified") };
  }, [appel]);

  return connectee ? demander : null;
}
