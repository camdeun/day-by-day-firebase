# Day by Day — two selectable planner themes

**Default:** the original pink Day by Day planner. Dragon Ball Z is optional.
On the sign-in screen select either button. After sign-in, change it anytime
under the gear icon → Account settings → Planner theme.

A choice affects only appearance, not planner entries. The signed-in
preference is stored in the existing private planner document and syncs with
the other planner data. The browser remembers the last look for the login
screen; a new device starts with the original pink appearance until it has
a preference. An explicit selection on the sign-in screen applies to the
account once sign-in succeeds. Existing users without a saved preference
start on the original Day by Day theme.

## Recommended installation for an existing deployed site

Use the **update-only** archive, which contains just the new/revised theme
files. Copy them into your existing project root, replacing same-named
files. Before copying, commit or back up any other changes.

These files are changed:
- index.html
- app.js
- cloud.js
- privacy.html
- theme.js
- theme-picker.css
- energy-theme.css
- energy-wallpaper.webp
- energy-characters.webp

Your existing Firebase web config, App Check key, notification config, rules,
service worker, PWA manifest and push functions are not included in the
update-only archive and will not be overwritten. No new Firestore rules or
Blaze upgrade are needed for theme selection.

If you use the **complete project** archive instead, preserve your own
firebase-config.js, app-check-config.js, notification-config.js, and any
other production settings. The full copy includes the public App Check key
you supplied; the notification VAPID key in this copy is only a placeholder.
Do not replace your live notification-config.js with that placeholder.

## Publish the change

From your existing Git repository in PowerShell:
```powershell
git status
git add index.html app.js cloud.js privacy.html theme.js theme-picker.css energy-theme.css energy-wallpaper.webp energy-characters.webp
git commit -m "Add selectable planner themes"
git push origin main
```

Refresh the live site after GitHub Pages finishes publishing. Test on phone
and computer: pink is the default, choose Dragon Ball Z in the login screen,
sign in, open Settings, switch back to pink, check that tasks are unchanged.
Wait for the Cloud connected status and then check your other device.
Your existing app icon remains the same and the PWA launch colors are pink,
matching the default.

## Artwork

The alternate theme uses generated fan art featuring Goku and Vegeta. It is
not an official Dragon Ball Z product. Obtain necessary rights before
public/commercial distribution of the character art or replace it with
original characters. The pink template and planner functionality do not
depend on the character art.

## Verification

The update was tested in a local browser using an in-memory sample account;
switching the visual theme preserved an existing water tracker entry,
and mobile login was visually checked. Unit tests covered default selection,
remembered choices, account application, blocked storage and merge behavior.
Real Firebase sign-in and cross-device sync must be confirmed on your live
deployment.
