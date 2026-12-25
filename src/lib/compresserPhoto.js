// src/lib/compresserPhoto.js
// Photo réduite avant l'envoi (1 280 px au plus, JPEG) : une photo de téléphone (3 à 10 Mo) dépasserait la limite de Vercel (4,5 Mo)
import { t } from "./langue";

export const compresserPhoto = (fichier, maxi = 1280, qualite = 0.82) =>
  new Promise((resolve, reject) => {
    const lecture = new FileReader();
    lecture.onerror = () => reject(new Error(t("Impossible de lire le fichier")));
    lecture.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error(t("Impossible de charger l'image")));
      image.onload = () => {
        const echelle = Math.min(1, maxi / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * echelle);
        canvas.height = Math.round(image.height * echelle);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff"; // pas de fond noir sous une image transparente
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", qualite);
        const base64 = dataUrl.split(",")[1];
        resolve({ base64, dataUrl, mimeType: "image/jpeg", sizeKB: Math.round((base64.length * 3) / 4 / 1024) });
      };
      image.src = lecture.result;
    };
    lecture.readAsDataURL(fichier);
  });
