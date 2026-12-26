/* =====================================================================
   scanner.js : lecture de code-barres + fiche produit Open Food Facts.
   - Android / Chrome : API native BarcodeDetector (aucune bibliothèque).
   - iPhone / Safari (pas de BarcodeDetector) : chargement à la demande
     de la bibliothèque libre ZXing 0.21.3 (licence MIT), hébergée dans
     vendor/zxing/ : aucun code n'est chargé depuis un site tiers.
   La caméra exige une page servie en HTTPS (voir README).
   ===================================================================== */
import { SCAN } from './config.js';

const ZXING_URL = new URL('../vendor/zxing/zxing.min.js', import.meta.url).href;
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

export const cameraAvailable = () => Boolean(navigator.mediaDevices?.getUserMedia);

/* Démarre la caméra dans <video>. Appelle onCode(code) une seule fois.
   Renvoie une fonction stop(). */
export async function startScan(video, onCode, onError) {
  let stopped = false;
  let stream = null;
  let zxReader = null;
  const stop = () => {
    stopped = true;
    try { zxReader?.reset(); } catch {}
    stream?.getTracks().forEach(t => t.stop());
    video.srcObject = null;
  };
  const done = code => { if (!stopped) { stop(); onCode(code); } };

  try {
    if ('BarcodeDetector' in window) {
      const supported = await window.BarcodeDetector.getSupportedFormats?.() || FORMATS;
      const detector = new window.BarcodeDetector({ formats: FORMATS.filter(f => supported.includes(f)) });
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      video.srcObject = stream;
      await video.play();
      const tick = async () => {
        if (stopped) return;
        try {
          const codes = await detector.detect(video);
          if (codes.length) return done(codes[0].rawValue);
        } catch {}
        setTimeout(tick, 250);
      };
      tick();
    } else {
      await loadScript(ZXING_URL);
      zxReader = new window.ZXing.BrowserMultiFormatReader();
      await zxReader.decodeFromConstraints(
        { video: { facingMode: 'environment' }, audio: false },
        video,
        result => { if (result) done(result.getText()); }
      );
    }
  } catch (err) {
    stop();
    onError(err);
  }
  return stop;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.ZXing) return resolve();
    const s = document.createElement('script');
    s.src = src; s.onload = resolve;
    s.onerror = () => reject(new Error('Impossible de charger le lecteur de code-barres.'));
    document.head.appendChild(s);
  });
}

/* Récupère la fiche produit. Lève une erreur lisible en cas d'échec. */
export async function fetchProduct(code) {
  const clean = String(code).replace(/\D/g, '');
  if (clean.length < 8) throw new Error('Code-barres invalide (8 chiffres minimum).');
  let res;
  try {
    res = await fetch(`${SCAN.API_URL}${clean}.json?fields=${SCAN.API_FIELDS}`);
  } catch {
    throw new Error('Open Food Facts injoignable. Vérifie ta connexion, ou décris le produit en texte.');
  }
  if (!res.ok && res.status !== 404) throw new Error(`Open Food Facts a répondu ${res.status}.`);
  const data = await res.json().catch(() => ({}));
  if (data.status !== 1 || !data.product) throw new Error('Produit introuvable dans Open Food Facts. Décris-le en texte.');
  return { code: clean, product: data.product };
}
