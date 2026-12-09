## 1. Workflow update

- [ ] 1.1 In `.github/workflows/deploy.yml`, change `actions/setup-node@v4` to `actions/setup-node@v6`
- [ ] 1.2 Run `npm test` and `npm run build` locally to confirm nothing else is affected

## 2. Verification

- [ ] 2.1 Open the PR and confirm the CI run passes with no Node 20 deprecation annotation
