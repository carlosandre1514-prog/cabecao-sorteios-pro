// firebase-app.js — liga o Firebase e entrega as funções ao app (window.firebaseFns). O que cada um pode
// ler e gravar é decidido no servidor, em database.rules.json: esta configuração é pública por natureza.
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, sendPasswordResetEmail, updatePassword, GoogleAuthProvider, signInWithPopup, deleteUser } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import { getDatabase, ref, set, get, onValue, push, update, remove, increment } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyCt4kqF8LcHkR7bn3gvF-1ZcpjVW3FH8YA",
  authDomain: "studio-7737408264-35a36.firebaseapp.com",
  databaseURL: "https://studio-7737408264-35a36-default-rtdb.firebaseio.com",
  projectId: "studio-7737408264-35a36",
  storageBucket: "studio-7737408264-35a36.firebasestorage.app",
  messagingSenderId: "35330544724",
  appId: "1:35330544724:web:d9e200c94f376a86ae09c1"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

// Disponibiliza globalmente para o app.js utilizar nas funções do app
window.firebaseAuth = auth;
window.firebaseDb = db;
window.firebaseFns = {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut,
    deleteUser,
    sendPasswordResetEmail,
    updatePassword,
    GoogleAuthProvider,
    signInWithPopup,
    ref,
    set,
    get,
    onValue,
    push,
    update,
    remove,
    increment
};

// avisa os outros scripts que o Firebase já pode ser usado
window.firebaseReady = true;
window.dispatchEvent(new Event('firebase-ready'));
