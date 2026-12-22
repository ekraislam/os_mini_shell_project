# Deployment Guide — Mini Shell & OS Lab Studio

This project requires a **Linux container host** (compiled C99 `./minishell`, GNU Bash, `gcc`, `bc`, `awk`).  
It **cannot** run on static/serverless hosts like Vercel, Netlify, or GitHub Pages.

## Safe Public Demo Mode (`PUBLIC_DEMO=1`)
Enabled automatically in `Dockerfile` and `render.yaml`:
- **Tab 1 (`Mini Shell Terminal`):** Live! Commands run inside the real compiled `./minishell` binary behind the 17-command allowlist and `demo_sandbox/`.
- **Tab 2 (`Linux OS Lab Studio`):** All 70 experiments run verified `Reference Code` only (in temp files with `save=False` and 512-char `stdin` limit), with Visualizers, Viva Q&A, Report Export, and Download enabled. Custom code editing, saving, and resetting are disabled (`HTTP 403`).
- **Tab 3 (`Linux Playground`):** Interactive PTY terminals and file writes are disabled (`HTTP 403`) so strangers cannot run arbitrary commands on the server. Sample files (`fork_demo.c`, `student_manager.sh`, `gub_info.sh`) stay readable.

> Local mode (`start_lab.bat` / `start_lab.sh`) leaves `PUBLIC_DEMO` unset, so **100% of features remain enabled locally**.

---

## Option 1: Deploy Free on Render (Recommended)
1. Push the `mini-shell/` folder as a GitHub repository (keep presentation scripts/PPT outside the repo).
2. Go to [Render](https://render.com) → **New +** → **Blueprint** (or **Web Service** → Docker) and connect your repo.
3. Render reads `render.yaml` automatically (`PUBLIC_DEMO=1`, `ALLOWED_HOSTS=.onrender.com`, health check `/api/status`).
4. Wait for the Docker build & start → open your `https://<your-app>.onrender.com` URL.

*(If you push the parent folder instead of `mini-shell/` alone, set Render's **Root Directory** to `mini-shell`.)*

---

## Option 2: Railway / Fly.io / Any Docker VPS
Build and run from inside `mini-shell/`:
```bash
docker build -t mini-shell-os-lab .
docker run --rm -p 8080:8080 -e PUBLIC_DEMO=1 -e ALLOWED_HOSTS="your-domain.com" mini-shell-os-lab
```
Note: Railway (`RAILWAY_PUBLIC_DOMAIN`), Render (`RENDER_EXTERNAL_HOSTNAME`), and Fly.io (`FLY_APP_NAME`) hostnames are also auto-trusted when present in the environment. Keep Gunicorn at **1 worker** (`-w 1 --threads 16`) so the in-memory API token stays consistent across requests.

---

## Option 3: Temporary Live Link from Your PC (Presentation Day)
If you want Ma'am to open the **live app** temporarily using Cloudflare Tunnel or ngrok:
```bash
PUBLIC_DEMO=1 ALLOWED_HOSTS=".trycloudflare.com" ./start_lab.sh
# In another terminal:
cloudflared tunnel --url http://127.0.0.1:8080
```
Stop the tunnel as soon as the demo ends.

---

## Environment Variables
| Variable | Default | Purpose |
|---|---|---|
| `PUBLIC_DEMO` | unset (local) | Set `1` to enable Safe Public Demo Mode |
| `ALLOWED_HOSTS` | unset (localhost only) | Comma-separated extra hosts (e.g. `.onrender.com,demo.example.com`) |
| `HOST` | `127.0.0.1` | Bind host when running `python web/app.py` directly |
| `PORT` | auto (`8080`...) | Server listen port |
