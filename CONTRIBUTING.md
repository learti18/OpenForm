# Contributing to OpenForm

Small, reproducible improvements are welcome. Start with a bug example, a test, a guide correction or an item on the [roadmap](ROADMAP.md). For file format or geometry changes, open an issue describing what someone is trying to make and one expected numerical result.

## Development

Use Node.js 22.13+ in the 22.x line, npm and Git. Fork [OpenForm](https://github.com/learti18/OpenForm/fork). Clone your fork and create a branch such as `fix/profile-closing`. From a local source archive you can start with `git init -b main` if there is no checkout.

```sh
npm ci
npm run dev
```

Run the following before opening a pull request. The check includes type checking, formatting, unit tests and the production build. Playwright tests open that build from disk, so rebuild after source edits.

```sh
npm run format
npm run check
npx playwright install chromium
npm run test:e2e
```

On Windows, use `npm.cmd` and `npx.cmd` if the PowerShell script shims are disabled. To use an existing Chrome instead of installing Playwright Chromium, set `$env:CHROME_CHANNEL = 'chrome'` in PowerShell. Browser tests run headless in isolated contexts. The screenshot tests write to `docs/`. Review image changes and include updated screenshots for visible UI changes. Avoid committing incidental differences from platform font rendering.

## Review checklist

1. Keep one workflow per pull request and describe how to reproduce the change. Attach before and after screenshots when appropriate.
2. Add a failing regression test first where practical. Geometry tests should state units and tolerances. Check undo, redo, saving and reopening, especially after modifying topology or links.
3. Use [the document conventions](docs/architecture.md). Existing version 1 files must keep loading. Describe any migration for later schemas.
4. Keep runtime resources offline and avoid embedding network services. Regenerate notices with `npm run build` when dependency versions change.
5. Submit original code and models, or explicitly licensed material with provenance. Do not copy proprietary binaries, source, icons, templates or third-party sample projects. Document observed behavior using your own small test models.

Contributions are provided under this repository's MIT license unless a separately documented compatible license applies. Be constructive, avoid harassment, and keep project discussions focused on reproducible behavior.

## Maintainer setup

The repository includes GitHub issue templates and a pull request template. After publishing it to a Git host, verify that Actions is enabled if using GitHub. The workflow runs with read-only repository permissions and uploads the offline HTML, licenses and guide on successful checks. Configure a required `verify` check on the main branch once the first workflow run is available. Releases should include the offline bundle and source for the same tag. No credentials or hosted service are required for normal editing.

## Windows contributors

Follow [the Rust build notes](desktop/README.md) for desktop setup, native tests and packaging. Include regression tests for native changes. Keep operating system access in the Rust host. Review the [workflow comparison](docs/parity.md) before claiming compatibility. The CI Windows job is separate from the web verification job.
