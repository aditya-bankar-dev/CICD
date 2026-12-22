# किराणा मॅनेजर – होस्टिंग व डिप्लॉयमेंट संपूर्ण मार्गदर्शक

हा मार्गदर्शक तुमचा प्रोजेक्ट (Node.js + Express + MySQL) **दुकानातल्या PC वर** किंवा **इंटरनेटवरील सर्व्हरवर (VPS)** चालवण्यासाठी आहे. प्रत्येक पायरीत कमांड दिल्या आहेत. जे मी स्वतः चालवून तपासले आहे ते **[तपासले]** आणि जे प्रत्यक्ष डोमेन/कंपनी-सर्व्हर नसल्याने तपासता आले नाही ते **[न तपासलेले]** असे लिहिले आहे.

---

## 1. आधी ठरवा: कुठे चालवायचे?

| पर्याय | कधी निवडा | फायदे | तोटे |
|---|---|---|---|
| **A. दुकानातला PC (Windows)** | बिलिंग फक्त दुकानात होते | इंटरनेट गेले तरी बिलिंग चालते. कमी खर्च. | PC बंद असेल तर सर्व बंद. घरी/बाहेरून पाहता येत नाही. |
| **B. इंटरनेट सर्व्हर (VPS + डोमेन + HTTPS)** | मालकाला घरून/मोबाईलवरून पाहायचे, अनेक दुकाने | कुठूनही चालते, सर्व्हर नेहमी चालू, बॅकअप सोपे | **दुकानात इंटरनेट गेले तर बिलिंग थांबते** (ऑफलाइन मोड नाही). दरमहा खर्च. |
| **C. मिश्र (शिफारस)** | दुकानात विश्वासार्हता + बॅकअप सुरक्षित | बिलिंग दुकानातल्या PC वर, रोजचा बॅकअप क्लाउडवर | थोडी जास्त सेटअप |

**माझी शिफारस:** एका दुकानासाठी **A + रोजचा बॅकअप बाहेर (pen drive/Google Drive)**. फक्त घरून अहवाल पाहायचे असतील किंवा अनेक शाखा असतील तरच **B**.

> महत्त्वाचे: प्रोजेक्टमध्ये **ऑफलाइन मोड नाही**. म्हणजे पर्याय B मध्ये दुकानातले इंटरनेट बंद पडले तर बिलिंग होणार नाही.

**शेअर्ड (cPanel) होस्टिंग** बहुतेक वेळा चालत नाही कारण Node.js + MySQL + सतत चालणारी प्रोसेस लागते. **Render/Railway सारखे PaaS** वापरता येतील, पण MySQL, कायमचा डिस्क (uploads/backups) आणि "sleep" न होणारा प्लॅन लागतो, त्यामुळे POS साठी मी ते सुचवत नाही.

---

## 2. सर्व पर्यायांना लागणारी तयारी

1. **Node.js 18 किंवा नवीन (LTS)** आणि **MySQL 8**.
2. प्रोजेक्ट फोल्डर (`grocery-management`).
3. एक मजबूत `JWT_SECRET` (`npm run gen-secret` ने मिळतो).
4. MySQL साठी **वेगळा युजर** (root वापरू नका).
5. **demo पासवर्ड वापरू नका.** खऱ्या दुकानासाठी `production_seed.sql` + `npm run create-admin` वापरा.

> `npm install` विसरू नका. झिपमध्ये `node_modules` नसतो. नाहीतर `nodemon is not recognized` सारखे एरर येतात. सर्व्हरवर `npm install --omit=dev` वापरल्यास nodemon लागत नाही आणि चालते **[तपासले]**.

---

## 3. पर्याय A – दुकानातला Windows PC

तपशीलवार पायऱ्या प्रोजेक्टमधील **`DEPLOYMENT.md`** मध्ये आहेत. थोडक्यात:

1. Node.js LTS व MySQL 8 इन्स्टॉल करा.
2. डेटाबेस तयार करा (Workbench मध्ये `database/database.sql`, नंतर `database/production_seed.sql` Run करा).
3. `copy .env.example .env` → `.env` मध्ये `DB_USER`, `DB_PASSWORD`, `JWT_SECRET` भरा.
4. `npm install` → `npm run create-admin` → `npm start`.
5. ब्राउझरमध्ये `http://localhost:5000`.
6. **PC चालू होताच आपोआप सुरू:** Task Scheduler → "When the computer starts" → `start-server.bat`. (क्रॅश झाल्यास हा स्क्रिप्ट आपोआप पुन्हा सुरू करतो.)
7. **दुकानातल्या इतर PC/टॅबलेटवरून:** सर्व्हर PC चा IP (`ipconfig`) वापरून `http://192.168.1.20:5000`. राउटरमध्ये त्या PC चा IP कायमचा (reserve) करा. फायरवॉल नियम (PowerShell, Administrator):
   `netsh advfirewall firewall add rule name="Grocery" dir=in action=allow protocol=TCP localport=5000`
8. **राउटरवर पोर्ट उघडू नका** (इंटरनेटवर थेट ठेवू नका). बाहेरून पाहायचे असेल तर पर्याय B वापरा.

---

## 4. पर्याय B – इंटरनेट सर्व्हर (Ubuntu 24.04 VPS) – पायरी-पायरीने

### 4.1 सर्व्हर घ्या
- कोणत्याही कंपनीकडून **VPS**: Ubuntu 24.04 LTS, 1 vCPU, **1–2 GB RAM**, 20+ GB डिस्क. एका दुकानासाठी इतके पुरते. भारतातून जवळचा रीजन (उदा. मुंबई) निवडा. किंमती बदलतात, त्यामुळे सध्याच्या किंमती तुलना करून घ्या.
- कंपनीकडून **snapshot/backup** सुविधा असेल तर चालू करा.
- सर्व्हर मिळाल्यावर तुम्हाला **IP पत्ता** आणि root लॉगिन मिळेल.

### 4.2 पहिले लॉगिन व सुरक्षा **[न तपासलेले – प्रत्यक्ष VPS वर]**
Windows PowerShell मधून:
```
ssh root@SERVER_IP
```
सर्व्हरवर:
```
apt update && apt upgrade -y
adduser grocery                 # मजबूत पासवर्ड द्या
usermod -aG sudo grocery
timedatectl set-timezone Asia/Kolkata
```
> **टाइमझोन महत्त्वाचा आहे.** VPS डिफॉल्ट UTC असतो. तो बदलला नाही तर "आजची विक्री" आणि रात्री 2 चा बॅकअप चुकीच्या वेळेत येतील. बदलल्यानंतर सर्व्हिसेस रीस्टार्ट करा (4.7 नंतर):
> `sudo systemctl restart mysql` आणि `pm2 restart grocery`.

SSH की ने लॉगिन (पासवर्डपेक्षा सुरक्षित). तुमच्या PC वर (PowerShell):
```
ssh-keygen -t ed25519
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh grocery@SERVER_IP "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
```
**नवीन विंडोमध्ये** `ssh grocery@SERVER_IP` चालते का पहा. चालले तरच पासवर्ड लॉगिन बंद करा:
```
sudo nano /etc/ssh/sshd_config      # PermitRootLogin no   आणि   PasswordAuthentication no
sudo systemctl restart ssh
```
फायरवॉल:
```
sudo ufw allow OpenSSH
sudo ufw allow 80
sudo ufw allow 443
sudo ufw enable
```
(पोर्ट 5000 आणि 3306 उघडू नका.)

### 4.3 आवश्यक सॉफ्टवेअर इन्स्टॉल करा
```
sudo apt install -y nginx mysql-server mysql-client unzip curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
node -v          # 18 किंवा जास्त
```
(NodeSource ओळ **[न तपासलेले]**. nginx, MySQL 8 आणि pm2 **[तपासले]**.)

### 4.4 डेटाबेस व MySQL युजर **[तपासले]**
```
sudo mysql
```
MySQL च्या आत:
```
CREATE DATABASE grocery_db CHARACTER SET utf8mb4;
CREATE USER 'grocery'@'localhost' IDENTIFIED BY 'इथे_मजबूत_पासवर्ड';
GRANT ALL PRIVILEGES ON grocery_db.* TO 'grocery'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```
> MySQL बाहेरून (इंटरनेटवरून) बंद ठेवा. डिफॉल्टने तो फक्त त्याच सर्व्हरवरून चालतो, तसाच ठेवा.

### 4.5 प्रोजेक्ट सर्व्हरवर चढवा **[तपासले – unzip/npm भाग]**
तुमच्या PC वरून (PowerShell, झिप जिथे आहे तिथे):
```
scp vijayalakshmi-grocery-v3.zip grocery@SERVER_IP:~/
```
सर्व्हरवर:
```
cd ~
unzip vijayalakshmi-grocery-v3.zip
cd grocery-management
sudo mysql grocery_db < database/database.sql
sudo mysql grocery_db < database/production_seed.sql
```
(demo/प्रशिक्षणासाठी `production_seed.sql` ऐवजी `database/sample_data.sql`.)

### 4.6 `.env` तयार करा **[तपासले]**
```
cp .env.example .env
mkdir -p ~/backups
nano .env
```
`.env` मध्ये हे ठेवा:
```
PORT=5000
HOST=127.0.0.1                  # फक्त nginx ला ॲप दिसेल
TRUST_PROXY=1                   # ऑडिट लॉग/लॉगिन लिमिटमध्ये खरा IP येण्यासाठी
DB_HOST=localhost
DB_USER=grocery
DB_PASSWORD=इथे_मजबूत_पासवर्ड
DB_NAME=grocery_db
JWT_SECRET=...                  # खालील कमांडचा आउटपुट पेस्ट करा
BACKUP_DIR=/home/grocery/backups
```
```
npm run gen-secret              # आउटपुट JWT_SECRET मध्ये टाका
chmod 600 .env
npm install --omit=dev
npm run create-admin            # तुमचा admin ईमेल व पासवर्ड
```

### 4.6.1 PM2 ने ॲप चालवा (आपोआप रीस्टार्ट) **[तपासले; `pm2 startup` वगळता]**
```
pm2 start ecosystem.config.js
pm2 status                       # "online" दिसले पाहिजे
pm2 logs grocery --lines 20
pm2 save
pm2 startup                      # तो छापलेली "sudo env PATH=..." ओळ कॉपी करून चालवा, मग पुन्हा: pm2 save
```
क्रॅश झाल्यास PM2 ॲप आपोआप परत सुरू करतो (मी प्रोसेस kill करून तपासले). सर्व्हर रीबूट झाल्यावरही चालू राहण्यासाठी `pm2 startup` लागतो **[न तपासलेले]**.

### 4.7 nginx (reverse proxy) **[तपासले]**
```
sudo cp deploy/nginx-grocery.conf /etc/nginx/sites-available/grocery
sudo nano /etc/nginx/sites-available/grocery        # server_name shop.example.com  ← तुमचे डोमेन
sudo ln -s /etc/nginx/sites-available/grocery /etc/nginx/sites-enabled/grocery
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```
या कॉन्फिगमध्ये: 6 MB पर्यंत अपलोड (उत्पादन चित्र/Excel), gzip, आणि खरा IP पाठवणे आहे. 7 MB फाईल nginx कडून `413` ने नाकारली जाते आणि छोटी फाईल ॲपपर्यंत जाते असे तपासले आहे.

आता ब्राउझरमध्ये `http://SERVER_IP` उघडा. लॉगिन पान आले पाहिजे.

### 4.8 डोमेन व DNS **[न तपासलेले – खरे डोमेन लागते]**
1. डोमेन खरेदी करा (उदा. `vijayalakshmi-kirana.in`).
2. DNS मध्ये **A रेकॉर्ड**: नाव `shop` (किंवा `@`) → `SERVER_IP`, TTL 300.
3. काही मिनिटांनी तपासा: `nslookup shop.vijayalakshmi-kirana.in`.
4. `deploy/nginx-grocery.conf` मधील `server_name` त्याच नावावर ठेवा, `sudo systemctl reload nginx`.

### 4.9 HTTPS (मोफत Let's Encrypt) **[न तपासलेले – खरे डोमेन लागते]**
```
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d shop.vijayalakshmi-kirana.in
sudo certbot renew --dry-run            # आपोआप नूतनीकरण चालते का तपासा
```
"redirect HTTP to HTTPS" हा पर्याय निवडा. आता `https://shop...` वर लॉगिन करा. ॲपने `HOST=127.0.0.1` मुळे थेट बाहेरून पोर्ट 5000 दिसत नाही, फक्त nginx मार्गे.

### 4.10 अंतिम तपासणी (सर्व्हर चालू झाल्यावर)
- [ ] `https://तुमचे-डोमेन` उघडते, कुलूप चिन्ह दिसते.
- [ ] admin ने लॉगिन; Settings मध्ये दुकानाचे नाव/पत्ता/UPI भरा.
- [ ] एक उत्पादन जोडा, एक बिल करा, पावती (PDF) उघडते.
- [ ] Marathi नाव दुकानाच्या नावात टाकून पावती तपासा (अक्षरे नीट येतात).
- [ ] Settings → **Run backup now** चालते; फाईल `~/backups` मध्ये येते.
- [ ] बाहेरच्या नेटवर्कवरून `http://SERVER_IP:5000` उघडत नाही.
- [ ] Settings → Users मध्ये cashier/manager बनवा; demo users नसावेत.

---

## 5. बॅकअप व रिस्टोअर (खूप महत्त्वाचे)

**स्वयंचलित:** ॲप रोज **रात्री 2 वाजता** (सर्व्हरच्या टाइमझोननुसार, म्हणून 4.2 मधील `Asia/Kolkata` ठेवा) `BACKUP_DIR` मध्ये बॅकअप घेतो आणि शेवटचे **14 दिवस** ठेवतो. `mysqldump` सर्व्हरवर असला पाहिजे (`mysql-client` मुळे येतो). वेगळ्या MySQL युजरनेही बॅकअप चालतो **[तपासले]**.

**सर्व्हरच्या बाहेर प्रत ठेवा.** एकाच डिस्कवरचे बॅकअप डिस्क गेल्यावर जातात. उदाहरणे:
- कंपनीचे **snapshot** (VPS पॅनेलमधून), आणि/किंवा
- आपल्या PC वर साप्ताहिक: `scp grocery@SERVER_IP:~/backups/*.sql D:\backups\` **[न तपासलेले]**
- रोज Google Drive ला (rclone): `sudo apt install rclone`, `rclone config`, मग `crontab -e` मध्ये `0 3 * * * rclone copy /home/grocery/backups gdrive:grocery-backups` **[न तपासलेले]**

**रिस्टोअर (चालवून तपासले):** नवीन रिकाम्या डेटाबेसमध्ये बॅकअप टाकून सर्व टेबलमधील नोंदी जुळल्या.
```
sudo mysql -e "DROP DATABASE grocery_db; CREATE DATABASE grocery_db CHARACTER SET utf8mb4;"
sudo mysql grocery_db < /home/grocery/backups/grocery_2026-11-27T....sql
pm2 restart grocery
```
> रिस्टोअर करण्यापूर्वी सध्याचा डेटाबेस आणखी एकदा बॅकअप करा. महिन्यातून एकदा रिस्टोअर प्रत्यक्ष तपासून पहा.

---

## 6. नवीन आवृत्ती चढवणे (अपडेट) व मागे जाणे

```
cd ~
pm2 stop grocery
cp -r grocery-management grocery-management.bak      # मागे जाण्यासाठी जुनी प्रत
unzip -o vijayalakshmi-grocery-v4.zip                 # .env, uploads, backups तसेच राहतात
cd grocery-management
npm install --omit=dev
# डेटाबेसमधील नवीन टेबल सर्व्हर सुरू होताना आपोआप तयार होतात (npm run migrate ने हाताने सुद्धा करता येते)
pm2 restart grocery
pm2 logs grocery --lines 20
```
**अपडेटपूर्वी Settings मधून बॅकअप घ्या.** काही बिघडले तर: `pm2 stop grocery`, `rm -rf grocery-management`, `mv grocery-management.bak grocery-management`, `pm2 restart grocery` (आणि गरज असल्यास बॅकअप रिस्टोअर).

---

## 7. देखरेख व लॉग

- ॲप लॉग: `pm2 logs grocery`, स्थिती: `pm2 status`.
- nginx: `sudo tail -f /var/log/nginx/error.log`.
- डिस्क/मेमरी: `df -h`, `free -m`.
- सर्व्हर बंद झाला तर कळावे म्हणून मोफत **uptime मॉनिटर** (उदा. UptimeRobot) वर `https://तुमचे-डोमेन/login.html` जोडा.
- ॲपमध्ये **Audit Log** (admin) कोणी काय केले ते दाखवतो. ऑडिटमध्ये खरे IP दिसतात (`TRUST_PROXY=1` मुळे; खोटा `X-Forwarded-For` दिला तरी तो चालत नाही हे तपासले आहे).

---

## 8. समस्या निवारण

| समस्या | कारण / उपाय |
|---|---|
| `'nodemon' is not recognized` | `npm install` केले नाही. `npm install` चालवा किंवा `npm start` वापरा. |
| `JWT_SECRET missing in .env` | `.env` नाही किंवा `JWT_SECRET` रिकामा. `npm run gen-secret` ने भरा. |
| `ER_ACCESS_DENIED_ERROR` | `.env` मधील `DB_USER`/`DB_PASSWORD` चुकीचे, किंवा MySQL युजरला `grocery_db` चे `GRANT` नाही (4.4). |
| `Server requested authentication using caching_sha2_password ... RSA public key` | नवीन आवृत्तीत (v4.1+) आपोआप सुटते जेव्हा MySQL त्याच PC/सर्व्हरवर असतो. MySQL दुसऱ्या मशीनवर असेल तर `.env` मध्ये `DB_SSL=1` (किंवा विश्वासू नेटवर्कवर `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=1`). |
| `ECONNREFUSED` (3306) | MySQL चालू नाही: `sudo systemctl start mysql`. |
| `Unknown database 'grocery_db'` | `database.sql` Run केला नाही. |
| `EADDRINUSE` | पोर्ट वापरात. `.env` मध्ये `PORT` बदला (आणि nginx मधील `proxy_pass` तोच). |
| ब्राउझरमध्ये **502 Bad Gateway** | ॲप बंद: `pm2 status` / `pm2 logs grocery`. `proxy_pass` चा पोर्ट `.env` च्या `PORT` शी जुळतो का? |
| अपलोड करताना **413** | फाईल 5–6 MB पेक्षा मोठी. लहान करा. |
| अपलोड करताना `This file is not a valid Excel (.xlsx)` | Excel नाही. **Template** बटणातून फाईल घ्या. |
| सर्व बिलांमध्ये/लॉगिनमध्ये IP `127.0.0.1` | `.env` मध्ये `TRUST_PROXY=1` नाही. |
| "आजची विक्री" चुकीची/रात्री बॅकअप भलत्या वेळी | सर्व्हर टाइमझोन UTC आहे. 4.2 नुसार `Asia/Kolkata` करा, `sudo systemctl restart mysql`, `pm2 restart grocery`. |
| `Too many failed attempts` | 10 चुकीच्या प्रयत्नांनंतर 15 मिनिटे थांबा. |
| `mysqldump` सापडत नाही | `sudo apt install mysql-client`. (Windows वर MySQL `bin` फोल्डर PATH मध्ये.) |
| certbot अपयशी | DNS A रेकॉर्ड अजून पोहोचला नाही, किंवा पोर्ट 80 बंद (ufw/कंपनी फायरवॉल). |
| `https` वर मिश्र (mixed) चेतावणी | फ्रंटएंड CDN (Bootstrap/Chart.js/icons) साठी इंटरनेट लागते; ब्लॉक असल्यास पान बिघडते. |

---

## 9. अंतिम सुरक्षा यादी

- [ ] demo पासवर्ड नाहीत; प्रत्येक व्यक्तीचे स्वतंत्र लॉगिन; सोडून गेलेल्यांचे **Disable**.
- [ ] मजबूत `JWT_SECRET`; `.env` (chmod 600) कोणालाही दिला नाही.
- [ ] MySQL साठी वेगळा युजर; MySQL इंटरनेटवर उघडा नाही; पोर्ट 5000/3306 बंद.
- [ ] HTTPS चालू; SSH फक्त की ने; root लॉगिन बंद; `ufw` चालू.
- [ ] लॉगिनवर 10-चुकीच्या-प्रयत्नांची मर्यादा चालू (मुलभूत).
- [ ] रोजचे बॅकअप **सर्व्हरच्या बाहेर** पण जातात; रिस्टोअर तपासले.
- [ ] `sudo apt update && sudo apt upgrade` महिन्यातून एकदा.
- [ ] ग्राहकांचे मोबाईल नंबर असतात, त्यामुळे बॅकअप फाईल्स इतरांना शेअर करू नका.

---

## 10. काय तपासले आणि काय नाही

**तपासले (टेस्ट सर्व्हरवर):** nginx कॉन्फिग (`nginx -t`) आणि प्रॉक्सी, gzip, 413 अपलोड मर्यादा, PM2 सुरू/क्रॅश-रीस्टार्ट, `HOST=127.0.0.1` (फक्त लूपबॅक), `TRUST_PROXY` ने खरे IP, लॉगिन मर्यादा प्रति-IP, MySQL वेगळा युजर, `npm install --omit=dev` (nodemon शिवाय), बॅकअप व रिस्टोअर, तसेच 168 + 50 स्वयंचलित बॅकएंड चाचण्या पास.

**तपासले नाही:** NodeSource इन्स्टॉल ओळ, `pm2 startup` (systemd), `ufw`, SSH की सेटअप, डोमेन/DNS, certbot (HTTPS), rclone/scp बॅकअप कॉपी, प्रत्यक्ष प्रिंटर/बारकोड स्कॅनर, प्रत्यक्ष मोबाईल/टॅबलेट ब्राउझर. पहिल्या वेळी कोणतीही पायरी अपयशी झाली तर त्याचा संपूर्ण एरर संदेश कॉपी करून विचारा.
