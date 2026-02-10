/* sw.js (PWA + FCM 統合版) */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));
self.addEventListener("fetch", () => {});

// FCM (compat) をSWで使う
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyBQClKqUmU5whIRbJBLzOzFpcIo1e7_v_Y",
  authDomain: "schedule-880c7.firebaseapp.com",
  projectId: "schedule-880c7",
  storageBucket: "schedule-880c7.appspot.com",
  messagingSenderId: "344047770391",
  appId: "1:344047770391:web:a791a6ffab2ddcaba4f552",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title ?? "通知";
  const options = {
    body: payload?.notification?.body ?? "",
    icon: "/icon192.png",
    badge: "/icon192.png",
    data: payload?.data ?? {},
  };
  self.registration.showNotification(title, options);
});
