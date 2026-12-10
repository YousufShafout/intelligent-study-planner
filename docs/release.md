# Publishing and deployment

## Prepare the release

From the repository root, use Node.js 26 and run the following checks.

```sh
npm ci
npm run typecheck
npm run build
npm run start
```

Open the printed local URL. Confirm that the example overview opens and that Calendar and Analytics load. The [final audit](final-audit.md) records the functional and accessibility verification already completed.

## Publish the repository

1. Choose the repository owner and visibility before creating an empty GitHub repository. If you want to keep the email in commit metadata private, configure Git for this repository to use the exact noreply address shown in your GitHub email settings. Enable GitHub’s private-email push protection if desired. [GitHub commit email guide](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address)
2. Review the files to be committed with `git status --short` and `git add --dry-run .`. Commit the source, tests, configuration, documentation, assets, and `package-lock.json`. Keep personal planner exports, credentials, local configuration, and generated files out of the repository.
3. Commit and push to the chosen repository. Use the branch you intend to deploy as the Vercel production branch. Before distributing the code for reuse, decide what license to grant and add the corresponding license text.

## Import into Vercel

Import the GitHub repository as a new project with the repository root selected. The repository’s [Vercel configuration](../vercel.json) supplies the framework, install, and build settings. [Git integration](https://vercel.com/docs/git) · [Project configuration](https://vercel.com/docs/project-configuration/vercel-json)

| Setting | Value |
| --- | --- |
| Framework preset | Next.js |
| Root directory | Repository root |
| Node.js | 26.x. Vercel selects the latest supported major matching `engines.node`. |
| Install command | `npm ci --include=dev` |
| Build command | `npm run build` |
| Output directory | Next.js preset default |
| Environment variables | None required |
| Production branch | The release branch chosen in GitHub |

[Vercel Node.js version selection](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)

After deployment, open the HTTPS URL in a fresh browser profile. Confirm the example timetable loads, open Calendar and Analytics, then start a personal workspace with sample data and reload it to confirm the save persists. Localhost, preview URLs, and the production URL each have their own browser storage. Any personal plan entered during the check stays with that browser profile and origin.
