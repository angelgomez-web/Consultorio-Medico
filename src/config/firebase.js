import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD3F9hIFzXPXyiR6GJTiBTWshmv31Xlxo0",
  authDomain: "consultorio-medico-4d0cb.firebaseapp.com",
  projectId: "consultorio-medico-4d0cb",
  storageBucket: "consultorio-medico-4d0cb.firebasestorage.app",
  messagingSenderId: "489180721625",
  appId: "1:489180721625:web:8e032b8508e04651dae9c8",
  measurementId: "G-3W127VVT1W"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);