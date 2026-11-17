# Frontend CI

The GitHub Actions workflow in `.github/workflows/frontend-ci.yml` runs `npm ci` and `npm run build` on every push to `main` and every pull request targeting `main`. The frontend currently has no test script, so the build is its available check. The job has read-only repository permission and stops after the build. It does not receive production secrets or deploy anything.

## Future deployment design (inactive)

After explicit owner authorization, a separate manually triggered deployment workflow could be proposed and reviewed. It should use a protected GitHub Environment with required reviewers so production access is granted only after approval. No deployment workflow, credentials, hook, or production connection is configured now. A passing CI run never deploys.
