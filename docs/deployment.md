# Deployment (testing setup, no fixed monthly cost)

| Part | Where | Cost |
|---|---|---|
| Website, API, background jobs | Render web service, `0.5c-512mb` plan | $7 a month. Always on. |
| Database | Render Postgres, **free** plan | $0. Render deletes free databases after 30 days. |
| Image worker (OCR, text removal, lettering) | **Google Cloud Run**, scales to zero | $0 when idle. The monthly free allowance covers several thousand pages. |
| Files | AWS S3, `eu-north-1` | Cents a month. |
| Translation | Gemini | Per page only. |

**How the worker behaves**
- **Settings:** 1 CPU and 4 GiB, one page at a time, at most 2 copies running at once.
- **When asleep:** the first page waits for it to start. About 11 s of that is loading the models; on Cloud Run, fetching the image adds more.
- **If the worker can't take a page yet:** the backend waits 20 s, then 40 s, before failing the page. This covers a worker that is asleep, starting, busy, or unreachable.
- **Measured locally on 1 CPU:** about 14 s per page including Gemini. That's 4–11 s to read the text and 0.3–5 s to letter it.

## 1. S3 bucket and keys (AWS)

1. Create a **private** bucket in `eu-north-1` (keep "Block all public access" on).
2. Create an IAM user for the app, with access keys and only this policy (replace `BUCKET`):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], "Resource": "arn:aws:s3:::BUCKET/*" },
    { "Effect": "Allow", "Action": ["s3:ListBucket"], "Resource": "arn:aws:s3:::BUCKET" }
  ]
}
```

## 2. Worker on Google Cloud Run

1. Install the Google Cloud CLI (`gcloud`) and sign in: `gcloud auth login`.
2. In the Google Cloud console, create a project and link a billing account.
3. **Set a budget alert:** Billing → Budgets & alerts. A $5 budget with email alerts is enough while testing.
4. Copy `worker/cloudrun.env.example.yaml` to `worker/cloudrun.env.yaml` (git-ignored), then fill in the S3 bucket and keys.
5. With Docker running, from the repository root:

```powershell
.\worker\deploy-cloudrun.ps1 -Project your-project-id
```

The script does the following:
- enables Cloud Run and Artifact Registry;
- creates an image repository in `europe-west1`;
- builds and pushes the worker image (large, because the models are inside);
- deploys the worker and prints `Worker__BaseUrl` and `Worker__ApiKey`.

To change settings later without rebuilding the image, add `-SkipBuild`.

## 3. Website on Render

1. Push the repository to GitHub.
2. In Render, choose **New → Blueprint** and pick the repository; `render.yaml` creates the web service and the database. Fill in the values it asks for:

| Variable | Value |
|---|---|
| `Translation__Gemini__ApiKey` | The Gemini API key |
| `Worker__BaseUrl`, `Worker__ApiKey` | Printed by the deploy script |
| `FileStorage__S3Bucket`, `FileStorage__S3AccessKey`, `FileStorage__S3SecretKey` | From step 1 |
| `AdminSeed__Email`, `AdminSeed__Password` | The first admin account |

3. Connect the domain (next section).

### Custom domain (Namecheap)

The Blueprint adds `manga3arabi.com` to the web service; Render adds `www.manga3arabi.com` itself and redirects it to the main address.

1. In Namecheap: **Domain List → manga3arabi.com → Manage → Advanced DNS**.
2. Delete what Namecheap put there by default: the parking-page `CNAME www`, the `URL Redirect @`, and any `A @` or `AAAA` records (Render does not support IPv6, and a leftover AAAA record breaks it).
3. Add two records, TTL 1 min (the shortest Namecheap offers) while setting up:

   | Type | Host | Value |
   | --- | --- | --- |
   | A Record | `@` | `216.24.57.1` |
   | CNAME Record | `www` | `manga3arabi.onrender.com` (the service's address shown at the top of its Render page) |

4. In Render: the web service's **Settings → Custom Domains**, click **Verify** on each domain. Once verified, Render issues the HTTPS certificate on its own (a few minutes; DNS can take up to an hour to spread) and redirects plain HTTP to HTTPS.
5. Leave the email records (MX, TXT) alone if the domain receives mail.

## Before a real launch

- **Database:** move it to a paid plan before the 30 days run out.
- **Worker:** consider the lighter text detector, for faster wake-ups.
