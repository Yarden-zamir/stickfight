# The archive on a schedule

A proposal. Nothing of it runs: `.github/workflows/archive.yml` has no schedule, and both of its jobs wait for a repository variable that does not exist.

The ledger holds 10,000 rows, about 400 to 500 matches. When it is full, nobody can play. Today a person has to think of `tools/archive.mjs`.

## Three steps, three authorities

| Step   | Who                                   | May                                                              | Credential                                                 |
| ------ | ------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------- |
| freeze | GitHub Actions, weekly                | read the public ledger, push `archive/next`, open a pull request | the token of the run, which ends with it                   |
| deploy | the owner, as today                   | merge and `kitshn deploy --app stickfight`                       | their own                                                  |
| delete | GitHub Actions, environment `archive` | `site.rows_mutate` on this one card                              | the OIDC identity of the run. No secret is stored anywhere |

No step can do the work of another. The job that reads what strangers wrote cannot delete, and the job that deletes cannot write to the repository. Neither installs a package: the tool needs only Node.

The match goes live between two runs, so a run deletes what the run before has frozen. The champions are counted by the build, so they change with the deploy.

## When a run stops halfway

- **Freeze:** nothing is lost, the rows are still there. The next run writes the same files again and replaces the branch.
- **Deploy:** the site does not serve the match, so its rows stay.
- **Delete:** readers ask the archive first, so the match is whole for them. Its oldest row, the `open`, goes first, and the next run deletes the rest. After the first refusal the run starts nothing new and fails. GitHub writes to whoever switched the schedule on.
- **Two at once:** the `concurrency` of the workflow lets the second one wait.

## How a wrong deletion is prevented

1. `--served` deletes a match only if its file is on `main` **and** the site serves it. Rubbish stays for a person to delete, because "this is no match" is a judgement of the code, and a bug there would hit every match.
2. The tool stops if it does not know what the moves were signed for, or if the site plays by newer rules than the checkout.
3. A file is never written over, so a stranger who posts under an old id cannot replace a match.
4. The job runs only on `main` and only in its environment.
5. If all of that fails, the owner takes the collection back to any time of the last 30 days: the page of the card, "Go back to…", with a passkey. Matches played since then are lost by that, so look soon.

What remains: kitshn has no right that is only for deleting. `site.rows_mutate` with `control` can also change and add rows. A changed move no longer fits its signature and is ignored, so the worst case is a lost match and not a false one.

## What the owner decides

1. **Do names from strangers go into the repository?** They do today, by hand. The proposal keeps a person in between: a pull request, no push to `main`. A full automatic would need a robot that deploys, which the rules of this project do not have.
2. **May this repository delete rows?** If not, switch on only the first job and delete by hand. That already removes most of the work.
3. **Who deletes rubbish?** The proposal says a person, with `node tools/archive.mjs --delete`. The price: somebody who floods the ledger still has to be noticed.
4. **How often?** Weekly is enough up to about 60 matches a day.

## Switching it on

Freeze only:

1. Allow Actions to create pull requests (repository settings, Actions, General).
2. Set the repository variable `ARCHIVE` to `on`, run the workflow once by hand and read the pull request.
3. Take the comment signs off the `schedule`.

Delete as well:

4. Make the environment `archive` in GitHub, limited to `main`, with the owner as a reviewer for the first runs.
5. In kitshn, trust this repository for exactly `refs/heads/main` and the environment `archive` (`DEPLOY_REPOSITORIES`), and check whether an owner-wide trust exists that is broader.
6. Give the Member of the repository `control` on the card with the one operation `site.rows_mutate`, with an end date. The rule of the collection asks for `control`, so `use` is not enough.
7. Set the variables `KITSHN_SERVER` and `ARCHIVE_DELETE`, run it by hand, and compare the number of rows before and after.

Not tried, because it needs the authority that this asks for: the login of the job at kitshn, and that the Wire in step 6 is enough.

To switch it off, set the variables to anything else. To take the authority back, remove the Wire.
