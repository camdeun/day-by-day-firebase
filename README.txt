Daily Planner — 2027 | Source code
================================
Open the extracted folder in VS Code.
Start the Live Server extension on index.html, or run:
    python -m http.server 8000
in that folder and visit http://localhost:8000.

index.html: page structure
style.css: pink theme, responsive layouts, and banner typography
app.js: planner pages, calendar, reminders, forms, local data storage
hearts.webp and fonts/: local visual/font assets and font licenses

This is standalone HTML, CSS, and JavaScript. No npm install is required.
The site stores user entries in localStorage for the current browser/origin.
The source archive contains no personal planner records. For existing records,
export a backup from the live site's Planner settings and import it on the new site.
Reminders appear in the planner; they do not provide background push notifications.
