# Siri Homes WhatsApp AI Agent: Cloud Version (24×7, Free)

यह version एक free cloud server (Render) पर चलता है, इसलिए **laptop और फ़ोन दोनों बंद रहें तब भी agent reply करता रहेगा।** Dashboard आप फ़ोन या laptop के browser से कहीं से भी खोल सकते हैं।

| काम | Free service |
|---|---|
| Agent चलाना | Render.com |
| Data और WhatsApp login save रखना | MongoDB Atlas |
| Server को सोने से रोकना | cron-job.org |
| Code रखना | GitHub |

कुल समय: लगभग 30–40 मिनट, सिर्फ़ एक बार।

---

## Step 1: MongoDB Atlas (database)

1. **cloud.mongodb.com** खोलें और login करें।
2. **Create** (या "Build a Database") दबाएँ और **M0 – Free** चुनें।
   - Provider: AWS
   - Region: **Mumbai (ap-south-1)** या **Singapore**
   - **Create Deployment** दबाएँ।
3. एक box खुलेगा जिसमें **database user** बनाना है:
   - Username: `siriagent`
   - Password: **Autogenerate** दबाकर password **copy करके Notepad में save करें**।
   - **Create Database User** दबाएँ।
4. Left menu में **Network Access** खोलें, फिर **Add IP Address** → **ALLOW ACCESS FROM ANYWHERE** (`0.0.0.0/0`) → **Confirm**।
   ⚠️ यह ज़रूरी है, नहीं तो Render database से connect नहीं कर पाएगा।
5. Left menu में **Database / Clusters** खोलें और अपने cluster पर **Connect → Drivers** दबाएँ।
6. वहाँ एक लंबी लाइन दिखेगी, ऐसी:
   ```
   mongodb+srv://siriagent:<db_password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
   ```
   इसे copy करके Notepad में रखें। फिर `<db_password>` हटाकर वहाँ step 3 वाला password लिखें (`< >` भी हटा दें)।
   **यही आपका `MONGODB_URI` है।**

---

## Step 2: GitHub पर code डालना

1. **github.com** खोलें और ऊपर दाएँ **+ → New repository** दबाएँ।
   - Repository name: `siri-homes-agent`
   - **Private** चुनें।
   - **Create repository** दबाएँ।
2. अगले page पर **"uploading an existing file"** वाले link पर click करें।
3. मेरी भेजी zip extract करें और **SiriHomesCloud** folder खोलें।
4. उस folder के अंदर की **सारी चीज़ें** (Ctrl + A: `server.js`, `package.json`, `render.yaml`, `README.md`, और `public` folder) select करें और GitHub के page पर **drag करके छोड़ दें**।
5. Upload पूरा होने दें, फिर नीचे **Commit changes** दबाएँ।
6. Check करें कि repository में सीधे `server.js`, `package.json` और `public` दिख रहे हैं। ये किसी दूसरे folder के अंदर नहीं होने चाहिए।

---

## Step 3: Render पर agent चालू करना

1. **dashboard.render.com** खोलें और **+ New → Web Service** दबाएँ।
2. **GitHub** connect करें (Authorize दबाएँ) और `siri-homes-agent` repository चुनें।
3. ये settings भरें:

   | Setting | क्या लिखें |
   |---|---|
   | Name | `siri-homes-agent` |
   | Region | **Singapore** |
   | Branch | `main` |
   | Language / Runtime | **Node** |
   | Build Command | `npm install` |
   | Start Command | `node server.js` |
   | Instance Type | **Free** |

4. नीचे **Environment Variables** में ये 3 जोड़ें (**+ Add Environment Variable**):

   | Key | Value |
   |---|---|
   | `MONGODB_URI` | Step 1 वाली पूरी लाइन (password के साथ) |
   | `DASHBOARD_PASSWORD` | dashboard के लिए अपना password (जैसे `Siri@2026dubai`) |
   | `NODE_VERSION` | `22` |

5. (Optional) **Advanced** में **Health Check Path** = `/health` डालें।
6. **Deploy Web Service** दबाएँ। 3–6 minute में ऊपर **Live** लिखा आएगा।
7. ऊपर आपका link दिखेगा, जैसे **`https://siri-homes-agent.onrender.com`**। इसे save कर लें।

---

## Step 4: cron-job.org (server को जगाए रखना)

Free server 15 minute तक कोई request न आए तो सो जाता है। यह step उसे हर 10 minute में जगाता रहेगा।

1. **console.cron-job.org** खोलें और **CREATE CRONJOB** दबाएँ।
2. ये भरें:
   - Title: `Siri agent awake`
   - URL: `https://siri-homes-agent.onrender.com/health` (अपना Render link + `/health`)
   - Execution schedule: **Every 10 minutes**
3. **CREATE** दबाएँ।

---

## Step 5: Dashboard खोलें और WhatsApp जोड़ें

1. अपना Render link खोलें। Browser login पूछेगा:
   - Username: कुछ भी (जैसे `admin`)
   - Password: वही जो `DASHBOARD_PASSWORD` में डाला था
2. **🤖 AI Agent Settings** में:
   - **API key** डालें (वही Gemini key)।
   - Model: `gemini-3.5-flash-lite`
   - **Save settings** दबाएँ।
   - ध्यान दें: laptop वाला data यहाँ अपने-आप नहीं आता। API key और properties एक बार फिर डालनी होंगी।
3. **🧪 Test Agent** में "hi" भेजकर देखें कि जवाब आ रहा है।
4. **⚠️ पुराना laptop वाला app बंद करें।** फ़ोन में **WhatsApp → Linked devices** खोलें और पुराने laptop वाले device पर tap करके **Log out** करें। Laptop की काली window भी बंद कर दें। ऐसा नहीं किया तो दोनों agent एक साथ reply करेंगे।
5. **📱 Connect WhatsApp** खोलें:
   - **Dashboard laptop पर खुला है:** फ़ोन से QR scan करें (WhatsApp → Linked devices → Link a device)।
   - **Dashboard उसी फ़ोन पर खुला है:** QR के नीचे अपना नंबर डालें (`918708850295`) और **Get code** दबाएँ। फिर WhatsApp → Linked devices → Link a device → **Link with phone number instead** में वह 8 अक्षर का code डालें।
6. Status **Connected** हो गया, तो काम पूरा। अब laptop बंद करके किसी दूसरे फ़ोन से message भेजकर test करें।

---

## ज़रूरी बातें

- **फ़ोन हर 14 दिन में एक बार खोलें।** WhatsApp का rule है कि हर 14 दिन में primary phone पर WhatsApp खोलना पड़ता है, वरना linked devices (यानी यह agent) logout हो जाते हैं।
- **Render पर बस एक free service रखें।** Render हर महीने 750 free घंटे देता है, जो एक service के 24×7 चलने के लिए काफ़ी है। दूसरी free service बनाई तो घंटे कम पड़ेंगे।
- **Server कभी-कभी restart होगा।** Render का free server बीच-बीच में 1–2 minute के लिए restart हो सकता है। Agent अपने-आप फिर जुड़ जाएगा और जिन ग्राहकों को जवाब नहीं गया, उन्हें reply कर देगा। QR दोबारा scan नहीं करना पड़ेगा, क्योंकि login MongoDB में save है।
- **Bulk messages न भेजें।** यह WhatsApp का official API नहीं है, इसलिए bulk या spam भेजने से नंबर ban हो सकता है। Agent सिर्फ़ आए हुए messages का जवाब देता है।
- **Code बदलना हो तो:** GitHub repository में नई file upload करें (Add file → Upload files → Commit)। Render अपने-आप नया version चला देगा।

## Problem हो तो

| Problem | Solution |
|---|---|
| Render Logs में `STARTUP FAILED: Could not connect to MongoDB` | `MONGODB_URI` में password सही है या नहीं देखें (`<` `>` हटाए?)। Atlas → Network Access में `0.0.0.0/0` जोड़ा? |
| Page पर लिखा है "Set DASHBOARD_PASSWORD…" | Render → Environment में `DASHBOARD_PASSWORD` जोड़ें, फिर **Manual Deploy → Deploy latest commit** दबाएँ |
| Link खोलने पर 1 minute तक loading | Server सो रहा था। cron-job.org वाला step ठीक से किया है या नहीं, check करें |
| QR नहीं आ रहा | Connect page पर **Restart connection** दबाएँ। Render → **Logs** में error देखें |
| "Logged out – link again" | फ़ोन से logout हो गया (या 14 दिन फ़ोन नहीं खुला)। फिर से link करें |
| Build fail (`npm install` error) | Render → Environment में `NODE_VERSION` = `22` है या नहीं देखें |

Render के **Logs** tab का screenshot भेजेंगे तो मैं error ठीक कर दूँगा।
