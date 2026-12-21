# CPath Labs – Partner Test Menu (login version)

Live link: https://cpathlabs.github.io/partners/

- This repository has **no prices**. Prices live in Firebase (project `cpathlabs-partners`)
  and are only sent to people who sign in.
- Admin login: username `admin`. Admins see Price A, B and C, add marketer logins,
  switch logins off and upload new price files (Admin → Price data).
- Marketers see only the price list the admin gives them.
- Sample reports: put PDFs in `reports/` and list them in `data/reports.js`.
- Settings (Firebase keys, username domain): `config.js`. The Firebase keys are meant to be public;
  security comes from the Firestore rules.
