# Deploy Team Syon ERP on Oracle Cloud (Always Free — $0/month)

This guide deploys the full stack (React + Vite web UI, Node.js + Express + Prisma API, PostgreSQL 16, and Caddy automatic HTTPS) onto a single **Oracle Cloud Infrastructure (OCI) Always Free** Ubuntu VM using a free DuckDNS subdomain (`a2os.duckdns.org`).

---

## Step 1 — Create an OCI Always Free Ubuntu VM

1. Sign in to the [Oracle Cloud Console](https://cloud.oracle.com/) (free account requires card verification; you stay at **$0/month** by selecting Always Free shapes).
2. Go to **Compute → Instances → Create Instance**:
   * **Name:** `syon-erp-vm`
   * **Image:** **Canonical Ubuntu 24.04 Minimal**
   * **Shape (Preferred):** Click **Change Shape → Ampere → `VM.Standard.A1.Flex`** (Always Free eligible) → **2 OCPUs, 12 GB RAM**.
     * *Fallback if OCI reports "Out of host capacity":* Try another Availability Domain in your Home Region, OR choose **AMD → `VM.Standard.E2.1.Micro`** (Always Free eligible: 1 OCPU, 1 GB RAM) and follow the 2 GB swap step in Step 4.
   * **Networking:** Create/select a VCN with a **public subnet** and **Assign a public IPv4 address**.
   * **SSH Keys:** Download the private key (e.g., `~/Downloads/ssh-key-2026-12-18.key`) and restrict its permissions locally:
     ```bash
     chmod 600 ~/Downloads/ssh-key-2026-12-18.key
     ```
   * **Boot Volume:** Default 47–50 GB (well within the 200 GB Always Free limit).
3. Click **Create** and note the VM's **Public IPv4 Address** (e.g., `129.154.xx.xx`).
4. *(Recommended)* Make the IP static for free: in the Instance details → **Attached VNICs → IPv4 Addresses → Edit** → change from Ephemeral IP to a **Reserved Public IP** so reboots never change your IP.

---

## Step 2 — Open Ports 80 & 443 in OCI Networking

1. On your Instance page, click your **Subnet** → click the **Default Security List**.
2. Click **Add Ingress Rules** and add two rules:
   * **HTTP:** Source CIDR `0.0.0.0/0`, Protocol `TCP`, Destination Port `80`
   * **HTTPS:** Source CIDR `0.0.0.0/0`, Protocol `TCP`, Destination Port `443`
3. Keep port `22` (SSH) open (ideally restrict Source CIDR to your own IP later). Do **not** open ports `5432` or `4000`.

---

## Step 3 — Claim Your Free DuckDNS Subdomain (`a2os.duckdns.org`)

1. Open [https://www.duckdns.org/](https://www.duckdns.org/) and sign in (Google or GitHub).
2. Under **Domains**, type `a2os` (if already taken, try `teamsyon`, `syonops`, or `syonfactory`) and click **add domain**.
3. Paste your OCI VM's **Public IPv4 Address** into the `current ip` box and click **update ip**.
4. Verify DNS resolves from your Mac:
   ```bash
   dig +short a2os.duckdns.org
   ```
   *(It should print your OCI VM's Public IPv4 address.)*

---

## Step 4 — Bootstrap the Ubuntu VM (OS Firewall + Docker)

SSH into your VM from your Mac:
```bash
ssh -i ~/Downloads/ssh-key-2026-12-18.key ubuntu@<YOUR_OCI_PUBLIC_IP>
```

### 4a. *(AMD 1 GB Micro VM Only)* Add 2 GB Swap
Skip this if you provisioned the 12 GB Ampere ARM VM.
```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 4b. Open Ports 80 & 443 in OCI's Pre-Installed `iptables` Firewall
OCI Ubuntu images ship with a strict `iptables` REJECT rule that blocks web traffic even after Step 2. Allow 80 & 443 and save permanently:
```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

### 4c. Install Docker Engine & Docker Compose
```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg unattended-upgrades
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
```
Log out and log back in (`exit`, then `ssh` again) so the `docker` group applies.

---

## Step 5 — Upload the Project to the VM

Prepare the destination folder on the VM:
```bash
sudo mkdir -p /opt/factory-erp
sudo chown -R ubuntu:ubuntu /opt/factory-erp
```

### Option A — Upload Directly from Your Mac (Fastest, No Git Repo Needed)
Run this from your **Mac**:
```bash
rsync -avz --exclude node_modules --exclude dist --exclude .env --exclude backups \
  -e "ssh -i ~/Downloads/ssh-key-2026-12-18.key" \
  /Users/saurabhkumar/Downloads/factory-management-starter/ \
  ubuntu@<YOUR_OCI_PUBLIC_IP>:/opt/factory-erp/
```

### Option B — Clone from a Private GitHub Repository
The code is on GitHub. On the VM:
```bash
git clone https://github.com/saurabhkumarjha1611-spec/factory-management-starter.git /opt/factory-erp
```

---

## Step 6 — Configure `.env` and Launch

On the OCI VM:
```bash
cd /opt/factory-erp
cp .env.production.example .env
chmod 600 .env
```

Generate a strong alphanumeric Postgres password:
```bash
openssl rand -hex 24
```

Edit `.env` (`nano .env`) and set:
```env
APP_DOMAIN=a2os.duckdns.org
POSTGRES_USER=factory_user
POSTGRES_PASSWORD=<PASTE_GENERATED_HEX_PASSWORD>
POSTGRES_DB=factory_management
```

Build and start the entire stack (Postgres + Migrations + App + Caddy HTTPS):
```bash
docker compose up -d --build
```

Check container status and logs:
```bash
docker compose ps
docker compose logs -f app caddy
```
*(Press `Ctrl+C` once Caddy logs that the TLS certificate for `a2os.duckdns.org` was obtained.)*

---

## Step 7 — Create Your First Admin Account (or Restore Existing Data)

### Fresh Database: Bootstrap First Admin
Password must be **at least 12 characters**:
```bash
docker compose exec \
  -e ADMIN_EMAIL="admin@teamsyon.com" \
  -e ADMIN_PASSWORD="ChangeMeToAStrong12CharPass!" \
  -e ADMIN_NAME="System Administrator" \
  app node apps/api/dist/scripts/createAdmin.js
```
*(This script refuses to run again once an active `ADMIN` user exists. Create the other 4–5 users from the **Users & Permissions** screen inside the app.)*

### Optional: Import an Existing PostgreSQL Dump Instead
If you are migrating existing data from a local database:
```bash
cat your_dump.sql | docker compose exec -T db psql -U factory_user -d factory_management
docker compose restart app
```

---

## Step 8 — Schedule Automated Daily Backups (2:00 AM)

Make the backup script executable and test it once:
```bash
chmod +x /opt/factory-erp/scripts/backup-db.sh
/opt/factory-erp/scripts/backup-db.sh
ls -lh /opt/factory-erp/backups/
```

Add a daily 2:00 AM cron job:
```bash
(crontab -l 2>/dev/null; echo "0 2 * * * /opt/factory-erp/scripts/backup-db.sh >> /opt/factory-erp/backups/backup.log 2>&1") | crontab -
```

---

## Step 9 — Verify Your Live Deployment

1. **HTTPS & DB Health:** Open `https://a2os.duckdns.org/api/health` → expect `{"status":"ok","database":"connected","service":"factory-api"}` with a valid padlock icon.
2. **Login & Session Cookie:** Open `https://a2os.duckdns.org`, sign in with your admin email/password, refresh the page (`Cmd+R`), and confirm you stay signed in.
3. **Live Chat (SSE):** Open a second incognito window logged in as another user, open **Team Syon Chat**, and confirm the header says **Live** (not *Polling fallback*) and messages arrive instantly.

---

## Day-2 Operations

* **Update & redeploy after code changes:**
  ```bash
  # Sync updated files (or git pull), then:
  cd /opt/factory-erp
  docker compose up -d --build
  ```
* **Switch to a custom domain later (e.g., `erp.teamsyon.com`):**
  Point your domain's `A` record to the OCI IP, update `APP_DOMAIN=erp.teamsyon.com` in `/opt/factory-erp/.env`, and run `docker compose up -d`. Caddy will automatically obtain the new certificate.
* **Restore from a backup:**
  ```bash
  gunzip -c /opt/factory-erp/backups/factory_YYYY-MM-DD_HHMMSS.sql.gz \
    | docker compose exec -T db psql -U factory_user -d factory_management
  ```
