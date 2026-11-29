# Bar Praza frontend

React 19, Vite, TypeScript and Tailwind 4. Everything runs in a Docker Compose workspace: Node, pnpm and the dependencies are never installed on the host.

## Quick start

```bash
docker compose up -d
```

The dev server is at http://127.0.0.1:5283. Run the checks with:

```bash
docker compose run --rm frontend sh -lc 'pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm format:check'
```

Add a dependency, then commit `package.json` and `pnpm-lock.yaml`:

```bash
docker compose run --rm frontend sh -lc 'pnpm add <package>'
```

Stop the workspace with `docker compose down`.

## Google sign-in (optional)

The staff panel shows **Continuar con Google** only when `VITE_GOOGLE_AUTHORIZE_URL` and `VITE_GOOGLE_CLIENT_ID` are both set in `.env`. The authorize URL must be https, or http on localhost, 127.0.0.1 or [::1]. The redirect URI the browser sends is `<origin>/auth/google/callback`, so the API's `GOOGLE_REDIRECT_URI` must name that same address.

## End-to-end tests against the platform

The specs under `e2e/real` and the axe checks run against the panel that bp-platform serves on https://bp.localhost. Start it from bp-platform with `PANEL_MODE=static make up` and `make seed`, then run `pnpm test:e2e:platform` with `API_URL=https://bp.localhost/`, `PANEL_ORIGIN=https://bp.localhost` and `NODE_EXTRA_CA_CERTS` pointing at Caddy's root certificate. The `e2e-platform` CI job does the same on a fresh platform.

## Branch strategy

```
main          production; releases only
publish-dev   test environment with a copy of the latest release of main (real production data)
dev           consolidation branch; every feature is merged here
  feature/<task>
  fix/<task>
  hotfix/<task>
```

Workflow:

1. Create `<feature|fix|hotfix>/<task>` from `dev`, for example `feature/login-form`.
2. Open a pull request into `dev`. The `verify` check must pass.
3. Merge into `dev`.
4. Merge `dev` into `publish-dev` to test with a copy of the latest release of `main`.
5. Merge into `main` as a release.

Rules for this repository:

- `main` and `dev` take no direct commits and no bypasses. All changes arrive through a pull request.
- Every commit is signed.
- History is linear. Merge pull requests with **Squash and merge** or **Rebase and merge**, and never create merge commits on `main` or `dev`.

This is a private repository on GitHub's free plan, where GitHub does not enforce branch rules. These rules depend on everyone following them.

### Set up signed commits

Add your SSH public key to GitHub a second time, with the type **Signing Key**. Then run these in each clone:

```bash
git config gpg.format ssh
git config user.signingkey <path-to-key>.pub
git config commit.gpgsign true
git config pull.ff only
git config merge.ff only
```

Replace `<path-to-key>` with the path to your key, for example `~/.ssh/id_ed25519`. Commits then show as **Verified** on GitHub.

Scope: read [docs/scope.md](docs/scope.md) before any task.
