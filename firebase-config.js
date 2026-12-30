import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
const app=initializeApp({apiKey:'AIzaSyCFtB5yBdeuQavGlEr0R86M9sGLfoxLT1c',authDomain:'universal-planner-3966d.firebaseapp.com',projectId:'universal-planner-3966d',storageBucket:'universal-planner-3966d.firebasestorage.app',messagingSenderId:'1061539000922',appId:'1:1061539000922:web:cfc109391ca1652e83de63'});
export const auth=getAuth(app), db=getFirestore(app);
