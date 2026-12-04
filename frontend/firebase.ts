// Configuración de Firebase de la app Workstation (proyecto yc-suite).
// Inicialización con el SDK npm (Firebase JS SDK 13.x).
// Este archivo se importa en index.tsx para que Firebase arranque con la app.
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";

// Configuración del SDK de la app Workstation, tal como la pasó Yoshio.
const firebaseConfig = {
  apiKey: "AIzaSyBGRLhcDfOqdQcTr4yLXwm4yqLi-_zdeyk",
  authDomain: "yc-suite.firebaseapp.com",
  projectId: "yc-suite",
  storageBucket: "yc-suite.firebasestorage.app",
  messagingSenderId: "168822502428",
  appId: "1:168822502428:web:6a2eb3846079d68bc95bd9",
  measurementId: "G-98FPS2QHH3"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

export { app, analytics };
export default app;
