# BABA Frontend

React frontend for the BABA customer, inventory, invoice, and transaction system, built with Vite and Material UI.

## Requirements

- Node.js 22.12+ and npm (verified locally with Node.js 24).
- The BABA backend running and allowing requests from the frontend origin through its CORS configuration.

## Run locally

1. Install the locked dependencies:

   npm ci

2. Copy the example settings to a local file (PowerShell):

   Copy-Item .env.example .env.local

3. Set VITE_API_URL in .env.local to your backend URL, without a trailing slash. The default is http://localhost:8081. Restart Vite after changing this value.
4. Start the development server:

   npm run dev

Open the local URL printed by Vite.

## Production build

npm run build

The generated site is in dist/. To inspect it locally:

npm run preview

VITE_API_URL is included at build time. Set the production backend URL before building. An HTTPS frontend needs an HTTPS backend. The frontend build does not include or deploy the backend.

The current Vite configuration targets hosting at the domain root. Hosting under a repository subpath, such as GitHub Pages, needs a matching Vite base setting and a new build.

## GitHub source files

Commit src/, public/, index.html, package.json, package-lock.json, vite.config.js, .gitignore, .env.example, and this README. Dependencies, generated dist/ files, local environment files, and logs are ignored.

All VITE_ environment values are visible to browser users. Never put secrets in them.

## Authentication

The backend security update is required for this frontend. Login and registration are connected to /api/auth. The browser session is kept in an HttpOnly cookie for 7 days from login. Reloading restores the session without extending its original expiry. Logout clears the cookie and revokes the account sessions. Browser writes include a CSRF token, and localStorage does not store login tokens.

An administrator generates a registration code from the Registration Codes page. Each code has no expiry but permits only one successful EMPLOYEE registration. Codes can be revoked before use. Only a digest is stored by the backend; copy the code when it is first shown.

The administrator Users page supports permanent deletion of login accounts. Existing business invoices/transactions are retained. Deleted accounts and their old tokens lose access. The current administrator cannot delete their own account.

Employees currently have all existing business operations. Only administrators manage users/codes and access backend metrics. Fine-grained business permissions are deferred.

The backend SECURITY.md explains how to configure JWT_SECRET and bootstrap the first administrator. Do not put these backend secrets into VITE_ variables.

Receipt previews and printing load protected images using authenticated requests.

## Verification

npm run build

The backend also has isolated security integration tests. Production deployment still needs a smoke test against the actual backend and MySQL configuration.
