// firebase.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

const firebaseConfig = {
    apiKey: "AIzaSyAu48ZBQwxQkuWKuopW6AckqB6GMUt-JDg",
    authDomain: "gamelibrary-800a5.firebaseapp.com",
    projectId: "gamelibrary-800a5",
    storageBucket: "gamelibrary-800a5.firebasestorage.app",
    messagingSenderId: "1094123478034",
    appId: "1:1094123478034:web:2eb97587e46f49a661cccb"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);