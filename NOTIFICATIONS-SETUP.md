# Day by Day — phone push notifications

This is the complete existing Firebase-connected planner, updated as an installable
web app. Your existing account data, sign-in, security rules, styling, calendar
and Home popups have been retained. The site remains hosted on GitHub Pages.

**Important:** Web push will not work until you complete the public key and backend
deployment steps. This release has been tested locally for reminder selection,
but has not sent a real notification to a phone or been deployed.

## 1. Generate the public Web Push key

1. Open https://console.firebase.google.com/ and select **alisia-planner-2027**.
2. Open Project settings → Cloud Messaging → Web configuration → Web Push certificates.
3. Click Generate key pair if none exists. Copy the **public** key.
4. Open `notification-config.js` and replace
   `PASTE_PUBLIC_WEB_PUSH_KEY_HERE` with the public key. Keep the quotes.

Never include a private VAPID key, service-account JSON, passwords or Admin
credentials in client code or GitHub. The existing Firebase Web SDK configuration
is public; the server uses its deployed service account automatically.

## 2. Deploy the reminder backend before installing the app

Firebase Cloud Functions and Cloud Scheduler require the Blaze (pay-as-you-go)
plan. Costs can apply; review pricing and configure billing alerts first. This
implementation checks the indexed next-due times every five minutes, reads
only due accounts, and uses deduplication to avoid sending the same reminder
twice in normal operation. It is more efficient than polling every device,
but should still be load-tested before a large public launch.

Install Node.js 22 (if needed) and open a terminal in the extracted project root.
The project already includes `firebase.json` and `.firebaserc`.

Windows PowerShell (if npm or firebase PowerShell scripts are blocked, use the
`.cmd` commands below; on macOS/Linux use npm and firebase without .cmd):

```powershell
npm.cmd install -g firebase-tools
firebase.cmd login
cd functions
npm.cmd install
npm.cmd test
cd ..
firebase.cmd deploy --only functions --project alisia-planner-2027
```

Firebase may prompt you to enable required Google Cloud APIs or confirm deployment.
Do not run this until you have reviewed billing. The functions are:

- registerPlannerPush: authenticated device registration / preference changes.
- removePlannerPush: authenticated device removal.
- testPlannerPush: sends a rate-limited test to the signed-in user's device.
- sendPlannerReminders: scheduled every five minutes; indexed due-device query.
- refreshPlannerSchedule: updates the registered devices when timing data changes.
- cleanupDeletedPlannerAccount: removes notification registrations after deletion.

The server-only `plannerPushDevices` collection stores registrations and
deduplication information, not in the existing planner data. The included rules explicitly deny client access to that collection and require
verified emails for planner access. You must deploy the updated rules for account
deletion to work. Review your current Firebase rules first so you do not overwrite
unrelated custom rules; see PUBLIC-LAUNCH-SETUP.md for the rollout order:

```powershell
firebase.cmd deploy --only firestore:rules --project alisia-planner-2027
```

The functions are configured for us-central1. If you change the region, also
update notification-config.js. The server notification link points to
https://camdeun.github.io/day-by-day-firebase/. If hosting elsewhere, change
WEBSITE in functions/index.cjs before deploying.

## 3. Update GitHub Pages

Replace your existing project files with all the extracted files (merge into your
existing Git repository; don't delete .git). Do not add the downloaded zip itself.
Keep local customizations you want to retain.

```powershell
git add .
git commit -m "Add phone push notifications"
git push origin main
```

Wait for GitHub Pages to publish. The new web manifest, service worker, icons and
notification code must be served over HTTPS at the same project path. The worker
does not cache the planner or bypass account sign-in.

## 4. Install on a phone and test

- iPhone/iPad (iOS/iPadOS 16.4 or later): open the website in Safari, tap Share,
  Add to Home Screen, enable Open as Web App if offered, and Add. Open the new icon.
- Android: use a supported Chrome/Android web browser and its Install app or
  Add to Home screen option.

Sign in, open **Account settings & backup → Push notifications**, choose your
preferences and tap **Enable notifications**. Accept the operating system's
permission prompt. Then select **Send test notification**, and check the
notification center. You can close the web app and wait for your next
scheduled reminder. If permission is denied, change it in device Settings.

Available choices:

- Timed tasks: approximately 15 minutes before the task; completed tasks skipped.
- Timed calendar plans/reminders: at the selected time.
- Travel: daily at 9 AM from 10 days before departure through trip day.
- Optional unfinished task summary at 7 PM.
- Optional wellness check-in at 6 PM.
- Optional task/trip names on the lock screen (off by default for privacy).

Times use the registered device's time zone. The five-minute scheduler and
network may delay delivery; push delivery is not guaranteed to an exact minute.
A 12-minute scheduler catch-up window prevents a small delay from losing reminders.
The app can resync registration when reopened. Each device is independently
enabled/disabled; signing out removes the current device's registration.
If the device's time zone changes, reopen the app so it refreshes its registration.

If the test says the backend is missing, confirm the functions were deployed to
alisia-planner-2027 and the correct public VAPID key was used. If the token expired,
disable and enable notifications again. Apple's iOS Focus and notification settings
may suppress or delay alerts. Notifications are not sent by SMS.

For more information:
- https://firebase.google.com/docs/cloud-messaging/web/get-started
- https://firebase.google.com/docs/cloud-messaging/web/receive-messages
- https://firebase.google.com/docs/functions/schedule-functions
- https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
