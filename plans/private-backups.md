# Private backups: strangers can't download them any more

Status: **Balaji said to do it on 26 Dec 2026.** Built on `feat/private-backups`; no real run yet · Written 26 Dec 2026

**Goal:** the nightly backup lies where only Balaji can fetch it. The code's repo is public, and everybody who is signed in at GitHub can download the files its runs keep. They are locked, but they don't need to be there.

**Done when:**

- [ ] A backup run is green, has no file under Artifacts, and `bellreply-backups` has a new release
- [ ] The restore rehearsal for `prod` is green after it
- [ ] Balaji's key opens the backup from the private repo
- [ ] The seven old files are deleted from the public repo
- [ ] After 14 days the oldest release is gone by itself

## Each night

```mermaid
flowchart TD
    A["2:07 at night, or<br/>before a deploy"] --> B["Copy the database<br/>and count every table"]
    B --> C{"Complete<br/>and locked?"}
    C -- no --> X["Red. Nothing<br/>leaves the machine"]
    C -- yes --> D{"Is the token<br/>set?"}
    D -- no --> E["Keep it in the public repo,<br/>green with a warning"]
    D -- yes --> F["Put it into the private repo,<br/>fetch it once, compare"]
    F -- worked --> G["Delete the ones<br/>older than 14 days"]
    F -- failed --> H["Keep it in the public repo,<br/>and the run is red"]
```

## The work

- `packages/db/scripts/keep-backup.sh`: puts a backup into the private repo as a release, and deletes old ones
- `backup.yml` calls it; `deploy-prod.yml` hands the token on. The checks before it stay as they are
- The private repo is empty, and a release needs a commit. The script writes a README when there is none, so nothing has to be prepared by hand
- `restore-rehearsal.yml` stays as it is: it makes its own backup and fetches none, because GitHub can't open a real one
- Docs: where backups are, how to fetch one, how to renew the token

## By Balaji's hand, in this order

1. Merge this. Without the token everything goes on as today, with a warning
2. Make the token and set the secret `BACKUP_REPO_TOKEN` (docs/production-setup.md, step 9)
3. Actions → Backup → Run workflow, in the daytime
4. Actions → Restore rehearsal → `prod`
5. Open the new backup with your own key (docs/07-operations.md, "Look into a backup")
6. Say the word, and the seven old files are deleted

## Not covered

- Whoever downloaded an old file still has it. Only the key opens it
- A second place outside GitHub. If the GitHub account is lost, the backups are lost with it
- Dev has no backups, as before. The names have room for them

## Risks

- **The token runs out** after a year. Then each night is red and the file stays in the public repo; a deploy to production stops too. Renewing takes five minutes
- **While nothing arrives, nothing is deleted.** Then old backups stay longer than 14 days, and the privacy page promises 14
- **A stolen token** can delete all backups there or put a false one there. It can't open one or touch the code
- **GitHub switches off timed runs** in a public repo after 60 days without any activity. No red run tells us. It sends an email before
