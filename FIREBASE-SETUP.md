# Day by Day — Firebase setup

This version adds real email/password accounts, an editable username (the welcome name), password changes, password reset emails, and cloud synchronization. The same account sees the same saved planner on each device.

## 1. Create a Firebase project

1. Go to https://console.firebase.google.com/ and create a project named Alisia Planner 2027 (a unique project ID is assigned automatically). Google Analytics is optional.
2. Under Authentication, click Get started. Enable the Email/Password provider in Sign-in method.
3. Open Authentication → Settings → Authorized domains. Add camdeun.github.io (only the domain, not the repository path). If you are testing locally, add localhost too if it is not listed.
4. Open Firestore Database and create the default database in Production mode. Select a suitable region.
5. In Firestore Database → Rules, paste the contents of firestore.rules and click Publish. This is for a NEW Firebase project. Each account can read and write only its own document. Do NOT use test mode or allow public reads/writes. Do not replace unrelated rules if working with an existing project.

## 2. Firebase web app configuration (already included)

1. In Project Overview click the web app icon (</>); register the app as Day by Day Planner. You do not need Firebase Hosting because the website lives on GitHub Pages.
2. In the SDK setup screen, choose the Config option (or locate the config object in the SDK code). If it's not shown, Project settings → General → Your apps will show it.
3. The public web configuration for alisia-planner-2027 has already been inserted into firebase-config.js. No changes are needed unless you switch Firebase projects.
4. The Firebase web configuration is public client configuration, not a password. Never include service-account keys, admin credentials or account passwords in source files.
5. Check that Authentication is enabled, Firestore exists, and the rules are published before creating test accounts.

## 3. Update the existing GitHub repository

If you have customized your existing site's CSS or added heart decorations, keep your existing style.css, fonts/ and hearts.webp. Copy these seven new or updated files into the existing repository:
- index.html
- app.js
- account.css
- cloud.js
- sync-core.js
- firebase-config.js
- firestore.rules

Do not replace your existing .git directory. The ZIP also includes the original pink planner style and assets if needed.
Use Live Server to preview (not file://). Firebase SDK imports require an internet connection.
Run in the existing Git repository:
    git add .
    git commit -m "Add Firebase sign-in and cloud sync"
    git push
Open https://camdeun.github.io/day-by-day-firebase/ after GitHub Pages deploys.

## 4. Test accounts and migration

1. Sign up using an email and a password with at least 8 characters. Choose your welcome username.
2. Add a test task or reminder. Wait for the header to show Cloud connected.
3. Sign in with the SAME email/password on your phone; the new task should appear.
4. Use Account settings to rename the welcome banner or change your password. Password changes require the current password. Forgot password sends a reset email.
5. If the computer has saved planner data from the old browser-only version, use Account settings → Import previous browser data on that computer. Confirm only if the old records are yours. This replaces the signed-in planner, so export a backup of any existing cloud data if necessary.
6. You can also export a backup from the old planner before deploying this version and use Import backup after sign-in. Do not clear browser website data before backing up.
7. Sign in with a DIFFERENT test account and confirm the first account's records are not visible. Delete test users later using the Firebase Console if desired.

## Details and limitations

- This app uses Firebase Authentication and Firestore. Passwords are never stored in Firestore or exported in backups.
- The username is the editable welcome name, not the email used for sign-in.
- Each account's state lives in plannerAccounts/{uid}. The new namespace does not reuse prior cloud collections; existing old Firebase data is not migrated automatically.
- Real-time listeners and transaction-based record/field merges reduce overwrites from simultaneous edits; edits to the same field may follow the last successful update. When offline, pending edits are held in the open tab. Reconnect, wait for Cloud connected, or export a backup before closing. Sign-out is blocked until pending edits sync.
- A single account currently has one Firestore document. The web app conservatively guards against oversized planner data; very large journals may need a multi-document design. Firebase's quotas and billing apply.
- Reminders are displayed within the planner and calendar; no background push notifications are included.
- This package contains the supplied public Firebase web configuration. The project owner still needs to enable email/password authentication, create Cloud Firestore, publish the security rules and test sign-in/sync. Realtime Database and Analytics are not used by this app.
