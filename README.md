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

## Current limitations

- The login component is a placeholder and is not connected to authentication. The logout navigation does not terminate a server session. Production access control requires backend authentication and authorization plus frontend integration.
- There are currently no automated test or lint scripts. A successful build checks compilation; invoice, payment, stock, and printing workflows also need verification against a test backend.
