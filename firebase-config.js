// Import the functions you need from the SDKs you need
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Your web app's Firebase configuration
// REPLACE THIS OBJECT WITH YOUR ACTUAL FIREBASE CONFIG
const firebaseConfig = {
    apiKey: "AIzaSyBW5YG1Y2_szWCd1wThmmlr7WP8gawSAlU",
    authDomain: "habit-tracker-app-3d470.firebaseapp.com",
    projectId: "habit-tracker-app-3d470",
    storageBucket: "habit-tracker-app-3d470.firebasestorage.app",
    messagingSenderId: "856003321671",
    appId: "1:856003321671:web:2c0f0e583a799341f3f662"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

// DEV MODE FLAG
// Set to true to bypass auth and use mock data
const DEV_MODE = false;

export { auth, db, googleProvider, DEV_MODE };
