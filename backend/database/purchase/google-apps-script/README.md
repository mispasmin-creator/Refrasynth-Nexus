# Google Apps Script Web App for Refrasynth Purchase FMS

Yeh Google Apps Script aapke master Google Sheet ko direct REST API me convert karta hai jisse **Refrasynth Purchase FMS** app bina Google Cloud Service Account ke live sync ho sake.

## Setup Steps (2 Minutes)

1. Apne Google Sheet ko kholein (jisme `INDENT`, `MGMT1`, `PO`, `DELIVERY`, `LAB TESTING`, `BILTY RECEIVED`, `MATERIAL RECEIPT`, `ACCOUNTS`, `TALLY`, `Order Cancel` tabs hain).
2. Top menu me **Extensions** > **Apps Script** par click karein.
3. Purana code delete karein aur `Code.gs` ka pura code paste kar dein.
4. Top right me blue button **Deploy** > **New deployment** par click karein.
5. Gear icon se type **Web app** chunein.
6. Fields set karein:
   - **Description**: Refrasynth FMS API
   - **Execute as**: Me (Aapka Google account)
   - **Who has access**: **Anyone** (Sabse important step!)
7. **Deploy** button dabayein.
8. "Authorize access" pop-up aayega -> apna account select karein -> "Advanced" -> "Go to Refrasynth FMS (unsafe)" -> "Allow" karein.
9. **Web app URL** copy kar lein (looks like: `https://script.google.com/macros/s/.../exec`).
10. Is URL ko environment variable me set karein:
    ```env
    GOOGLE_APPS_SCRIPT_URL="https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec"
    ```

## Kya-kya features hain is script me:
- **`doGet?action=getAllData`**: Saare 10 tabs ka data Row 6 se read karke ek clean JSON me return karta hai.
- **`doGet?action=test`**: Sheet connection check karta hai aur tabs verify karta hai.
- **`doPost (action: appendRow)`**: Indent, PO, Lift, Lab test, etc. ka naya row sheet me append karta hai.
- **`doPost (action: updateIndentStatus)`**: Management approval status aur approved quantity ko direct cell me update karta hai.
