/* Dedicated Web Push worker. No offline data caching or authentication interception.
   Scope is registered explicitly under the GitHub Pages project path. */
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.stopImmediatePropagation();
  const target = self.registration.scope;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const open = windows.find(client => client.url.startsWith(target));
    if (open) return open.focus();
    return self.clients.openWindow(target);
  })());
});
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');
// Match firebase-config.js if the project is changed. This is public web configuration.
firebase.initializeApp({
  apiKey: "AIzaSyAnBqwOkOnh1NmOK8w27jl5lWqYPuv5bEc",
  authDomain: "alisia-planner-2027.firebaseapp.com",
  databaseURL: "https://alisia-planner-2027-default-rtdb.firebaseio.com",
  projectId: "alisia-planner-2027",
  storageBucket: "alisia-planner-2027.firebasestorage.app",
  messagingSenderId: "35445812326",
  appId: "1:35445812326:web:629bfd6421635a539a91a7",
  measurementId: "G-YZKBPGS51S"
});
const messaging = firebase.messaging();
// Notification payloads are displayed by FCM automatically in the background.
// Support data-only payloads as well, without creating duplicate notifications.
messaging.onBackgroundMessage(payload => {
  if (payload.notification) return;
  const data = payload.data || {};
  return self.registration.showNotification(data.title || 'Day by Day', {
    body: data.body || 'You have a planner reminder.',
    icon: new URL('icons/icon-192.png', self.registration.scope).href,
    tag: data.tag || undefined
  });
});
