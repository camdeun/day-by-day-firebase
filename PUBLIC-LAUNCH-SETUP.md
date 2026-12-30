# Day by Day: public-user launch setup

The entire project includes email verification, self-service account deletion,
a privacy-policy page, optional Firebase App Check, and an indexed notification
scheduler. No new Firebase project is needed; keep alisia-planner-2027.

**Preserve your public Web Push key:** this source archive includes a placeholder
in notification-config.js. Back up your existing configured notification-config.js
or copy its public Web Push key into the new file. Preserve any personal edits,
your .git folder, and your local settings. Never include private credentials.

## 1. Email verification and account deletion (Spark or Blaze)

In Firebase Console > Authentication:
- Verify that Email/Password sign-in remains enabled.
- Open Templates and review the Email address verification and Password reset emails.
- Set the app's name and support email as appropriate. The new client automatically
  requests email verification after signup; existing users also verify once.
- Confirm your GitHub Pages domain (camdeun.github.io) remains authorized.

Push the updated frontend to GitHub first. The updated client can still open
already-verified accounts with the old rules, but account deletion will not work
until you publish the new rules. Next, publish the new firestore.rules (either
in Firebase Console > Firestore Database > Rules, or using the command below).
If you have other custom database rules, merge rather than replace them.

```powershell
firebase.cmd deploy --only firestore:rules --project alisia-planner-2027
```

The new rules allow only verified account owners to access their private planner.
The owner must reenter their password and type DELETE to delete the planner and
Firebase Authentication account. The deletion transaction creates an immutable
minimal accountDeletions/{uid} marker so older sessions cannot recreate the data.
The client allows finishing deletion if authentication removal is interrupted.
With the notification backend enabled, the server removes registered devices
and registration-limit metadata for deleted accounts. Do not manually remove
the deletion-marker collection; it protects against old credentials.

Test with a NEW throwaway account (not your real planner):
1. Create it. The verification screen should prevent planner access.
2. Verify the email through the link and tap "I've verified my email".
3. Add a task, sign in on another device and verify that only this account sees it.
4. Export a backup if desired. Open Account settings and select Delete my account.
5. Confirm that a wrong password or wrong confirmation text prevents deletion.
6. With correct credentials, confirm the planner and sign-in are removed.
7. Verify the throwaway account cannot sign in again. Your original account
   remains untouched. The deletion marker will remain (it stores no planner content).

**Do not skip testing with a disposable account.** Re-authentication, verification
email delivery and production security rules require testing on the live project.

## 2. Privacy policy (Spark or Blaze)

privacy.html is linked on the login screen, footer and Account Settings. It
includes your selected public contact email: c.cameron48@yahoo.com.
Review it before launch and edit it to reflect your actual operations, providers,
retention, support process and intended audience. This is a practical draft, not
a legal compliance certification. Do not add features that conflict with the
policy without updating it. Remove old exported data yourself if needed.

## 3. Firebase App Check (roll out in monitor mode first)

Official guide: https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider

1. Open your existing Firebase project in Firebase Console.
2. Open App Check (under Build / Security), choose your registered web application,
   and register reCAPTCHA Enterprise as its provider. Create a website score-based
   key in Google Cloud if prompted; allow camdeun.github.io (host, not project path).
   Review any reCAPTCHA billing/quota requirements before proceeding.
3. In app-check-config.js, replace PASTE_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY_HERE
   with the public site key. This is a different key from the Web Push VAPID key.
4. Save and push the updated frontend. App Check initializes before Auth/Firestore.
5. Test registration, login, synchronization, account deletion and notifications
   on desktop and the installed phone app. Monitor valid/invalid requests in
   Firebase App Check. Leave enforcement OFF while older clients update.
6. Only when valid requests are consistently observed, enable enforcement for
   Cloud Firestore (and Authentication if supported by your project/plan) in the
   Firebase Console. If a legitimate device is blocked, review the metrics and
   temporarily turn enforcement OFF while resolving the configuration.
7. For callable Cloud Functions (Blaze), after verification, change
   enforceAppCheck to true in functions/security-config.cjs and deploy functions.

Do not use a secret key or debug token in your public Git repository. Do not
enable enforcement before the new site is deployed, as it can lock users out.
App Check reduces unauthorized app-client requests; it does not replace
Authentication or Firestore rules.

## 4. Billing alerts and usage monitoring

On Spark, use Firebase Console > Usage and billing and Firestore > Usage to
review daily reads/writes. Spark shares its limits across users. Automatic
phone pushes remain unavailable until Blaze billing and functions are deployed.

If you decide to enable Blaze, link an active billing account and review pricing.
In Firebase Console > Settings > Usage and billing > Details & settings, or
Google Cloud Console > Billing > Budgets & alerts, create a project-scoped monthly
budget you are comfortable with (for example $5), and email alerts at 50%, 90%,
and 100%. Alerts alone do not stop charges. Google Cloud also has supported
service-specific spend-cap options; check applicability before using them, since
pausing critical services can affect users. Review actual charges regularly.
Do not deploy billable backend resources before approving the costs.

## 5. More efficient push notifications (Blaze only)

Use NOTIFICATIONS-SETUP.md for backend deployment. Review the existing
notification-config.js public key, then:

```powershell
cd functions
npm.cmd install
npm.cmd test
cd ..
firebase.cmd deploy --only functions --project alisia-planner-2027
```

Ten logic tests should pass. Deploy uses the same project and keeps the existing
website hosting on GitHub Pages. The new backend uses a numeric nextDueAt index
to query only due devices rather than scanning all registered devices every
five minutes; a Firestore trigger wakes devices when tasks, plans or trip timing
changes. Devices without any enabled reminder category are not scheduled, and
idle devices with enabled categories are refreshed no more than once per day
unless the account changes or a reminder is approaching. Each account may enable
up to five devices, with registration and test-notification rate limits.

Notification registration, account deletion cleanup and scheduler checks still
require a deployed Blaze backend. The client feature can be left unchanged on
Spark; background pushes will not work until the backend is deployed. If you had
deployed an earlier backend, existing devices need to reopen/re-enable
notifications to populate nextDueAt. The previous backend was not deployed in
this project based on the setup history.

If deploying Firestore event functions fails because of the database location,
check the Firestore location and configure a supported region for those event
triggers. Keep callable function and client regions matched. The scheduled
function is bounded to at most 500 due devices each run and has a short catch-up
window. Load-test and monitor latency, costs, and failures before a large launch;
this is an improvement, not an unlimited-scale delivery guarantee.

## Useful official documentation

- https://firebase.google.com/docs/auth/web/manage-users
- https://firebase.google.com/docs/firestore/security/rules-conditions
- https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider
- https://firebase.google.com/docs/projects/billing/budget-alerts
- https://firebase.google.com/docs/functions/firestore-events
