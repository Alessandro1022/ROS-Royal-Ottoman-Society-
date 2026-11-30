# Royal Ottoman Society – krypterad app

Steg 1: server + admin-panel. Appen (Expo) kommer i steg 2.

```
ros-app/
├── server/   Matrix-server (Synapse + Postgres + Caddy) → Oracle Cloud Free
└── admin/    Admin-panel (Next.js) → Vercel
```

Kostnad: 0 kr/mån. Vercel kan inte köra själva servern (den måste vara igång dygnet runt), därför ligger den på Oracle.

---

## 1. Lägg upp på GitHub (5 min)

**Enklast, via webben:**
1. Packa upp zip-filen på datorn.
2. Gå till github.com/new → namn `ros-app` → välj **Private** → Create repository.
3. Klicka "uploading an existing file" och dra in **innehållet** i mappen `ros-app` (mapparna `admin`, `server` och filerna).
4. Commit changes.

> Om `.gitignore` inte följer med (dolda filer): klicka Add file → Create new file → döp till `.gitignore` och klistra in innehållet från filen.

**Eller med terminalen:**
```bash
cd ros-app
git init && git add . && git commit -m "ROS steg 1"
git branch -M main
git remote add origin https://github.com/DITT-KONTO/ros-app.git
git push -u origin main
```

## 2. Gratis adress via DuckDNS (2 min)

1. Gå till duckdns.org → logga in med GitHub.
2. Skapa en subdomän, t.ex. `ros-society` → du får `ros-society.duckdns.org`.
3. Låt fliken vara öppen – IP-adressen fyller du i efter steg 3.

## 3. Gratis server på Oracle Cloud (15 min)

1. Skapa konto på cloud.oracle.com/free. Välj **Home Region: Sweden Central (Stockholm)** – går inte att ändra senare. Kort krävs för verifiering men debiteras inte.
2. Menu → Compute → Instances → **Create instance**:
   - Image: **Ubuntu 24.04**
   - Shape: **Ampere → VM.Standard.A1.Flex**, 2 OCPU, 12 GB minne
   - Networking: låt den skapa nytt VCN med publik IP
   - SSH keys: **Save private key** (spara filen!)
   - Create. Får du "Out of capacity" – prova en annan Availability Domain eller vänta någon timme.
3. Kopiera instansens **Public IP** → klistra in i DuckDNS → update ip.
4. Öppna portar i Oracle: Instansen → Subnet → Default Security List → **Add Ingress Rules**:
   - Source `0.0.0.0/0`, TCP, port `80`
   - Source `0.0.0.0/0`, TCP, port `443`

## 4. Installera på servern (10 min)

Logga in (Mac/Linux-terminal, Windows PowerShell):
```bash
chmod 600 ssh-key.key
ssh -i ssh-key.key ubuntu@DIN-IP
```

Kör på servern:
```bash
# Öppna portar i Ubuntus egen brandvägg (Oracle blockerar annars)
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save

# Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit
```

Logga in igen (så Docker-behörigheten gäller), sen:
```bash
git clone https://github.com/DITT-KONTO/ros-app.git
# Privat repo: användarnamn = ditt GitHub-namn, lösenord = en Personal Access Token
# (GitHub → Settings → Developer settings → Tokens (classic) → scope "repo")

cd ros-app/server
cp .env.example .env
nano .env        # MATRIX_DOMAIN=ros-society.duckdns.org + ett långt POSTGRES_PASSWORD
chmod +x scripts/*.sh
./scripts/setup.sh
docker compose up -d
```

Testa i mobilen: `https://ros-society.duckdns.org/_matrix/client/versions` ska visa JSON.

Skapa admin-konto och token:
```bash
./scripts/create-admin.sh admin
```
Kopiera raden `SYNAPSE_ADMIN_TOKEN=...` – behandla den som ett lösenord.

## 5. Admin-panelen på Vercel (5 min)

1. vercel.com → Add New → Project → välj `ros-app`.
2. **Root Directory: `admin`** (viktigt).
3. Environment Variables:

   | Namn | Värde |
   | --- | --- |
   | `SYNAPSE_URL` | `https://ros-society.duckdns.org` |
   | `SYNAPSE_ADMIN_TOKEN` | från steg 4 |
   | `ADMIN_USER` | valfritt användarnamn |
   | `ADMIN_PASSWORD` | långt slumpat lösenord |

4. Deploy → öppna `xxx.vercel.app` → logga in.

## 6. Testa

1. Skapa en inbjudningskod i admin-panelen.
2. Ladda ner **Element** (App Store) → byt server till `ros-society.duckdns.org` → registrera med koden.
3. Skapa ett rum → det ska stå att det är krypterat.

Funkar det är steg 1 klart. Steg 2 = vår egen Expo-app.

---

## Vad setup.sh slår på

- Ingen federation (servern pratar inte med andra Matrix-servrar)
- Registrering kräver inbjudningskod
- Kryptering på i alla nya rum
- Ingen närvarostatus, inga länkförhandsvisningar, IP-adresser sparas max 1 dag
- Caddy loggar inga förfrågningar

## Underhåll

```bash
cd ros-app/server
git pull
docker compose pull && docker compose up -d   # uppdatera, gör det varje månad
```

Backup: `server/data/` innehåller databasen och serverns nycklar. Kopiera den krypterat någon annanstans regelbundet.

## Felsökning

- **Sidan laddar inte:** kolla att DuckDNS har rätt IP, att portar 80/443 är öppna i både Oracle och iptables.
- **Certifikatfel:** `docker compose logs caddy` – oftast port 80 stängd.
- **Admin-panelen visar fel:** kolla `SYNAPSE_URL` (utan `/` på slutet) och token i Vercel, redeploya efter ändring.
