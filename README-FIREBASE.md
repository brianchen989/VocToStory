# Firebase 登入與跨裝置同步設定

本專案維持原生 HTML/CSS/JavaScript ES Modules，不需要前端框架或打包工具。Google Authentication 與 Firestore 使用 Firebase 模組化 Web SDK；目前文章內容仍是前端模擬，Firebase AI Logic 會在後續階段串接。

## 1. 建立 Firebase 專案與 Web App

1. 在 Firebase Console 建立或選取課程專案。
2. 專案設定 → 一般 → 新增 Web App，複製 Firebase SDK 設定物件。
3. 將值填入 `js/modules/firebaseConfig.js`。這些 Web App 設定值會出現在瀏覽器，不是管理員私密金鑰；資料安全由 Authentication 與 Firestore Rules 控制。
4. Authentication → Sign-in method → 啟用 Google。
5. Authentication → Settings → Authorized domains 加入 `localhost` 與 GitHub Pages 網域（例如 `你的帳號.github.io`）。只填網域，不加 `https://`、路徑或連接埠。
6. 建立 Cloud Firestore 資料庫，選擇 Standard edition 與符合課程／使用者所在區域的地點。

## 2. 發佈 Firestore 安全規則

先安裝 Node.js，再於專案目錄執行：

```powershell
npx -y firebase-tools@latest login
npx -y firebase-tools@latest projects:list
npx -y firebase-tools@latest use --add
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes
```

`use --add` 時選剛建立的 Firebase 專案。不要把 Firestore 暫時切成公開測試規則。`firestore.rules` 是安全規則原型：它限制每位登入者只能讀寫 `users/{自己的 uid}/...`，並驗證使用者設定、字庫欄位和故事資料結構。正式公開給更多人使用前，請在 Firebase Emulator / Rules Playground 測試並檢查規則。

## 3. 本機測試

在專案目錄啟動靜態伺服器：

```powershell
py -m http.server 4173
```

瀏覽 `http://localhost:4173`。登入後，Firebase Auth 會以瀏覽器本機持續登入狀態；用同一 Google 帳戶在另一台設備登入時，字庫、設定、SRS 與最近 10 筆故事都從 Firestore 載入。不同設備不共享瀏覽器 session，但共用帳號的雲端資料。

若 `firebaseConfig.js` 還保留 `YOUR_...` 範例值，登入頁會停在 Firebase 尚未設定狀態；「本機預覽」仍可測試畫面，但預覽資料只存在該裝置的 localStorage，不會與 Google 帳號合併。

若本機預覽已有字庫或故事，完成 Google 登入後會看到可選擇的匯入提示。按「匯入目前帳號」會複製該裝置的單字與 SRS 進度、故事紀錄及本機偏好；同一帳號中已存在的單字會略過並保留雲端進度。略過提示不會刪除本機資料；以後仍可從這台裝置匯入。

## 4. GitHub Pages

把專案推送至 GitHub，進入 Repository → Settings → Pages，選擇要發布的 branch 與資料夾。部署完成後，將該網站網域新增至 Firebase Authentication 的 Authorized domains。使用者從該網址開啟網站、登入同一 Google 帳戶，即可跨裝置讀取 Firestore 資料。

## Firestore 資料路徑

- `users/{uid}`：登入者基本資料。
- `users/{uid}/settings/preferences`：抽字模式、風格標籤、自訂提示。
- `users/{uid}/vocab/{wordId}`：單字與 SRS 進度。
- `users/{uid}/stories/{storyId}`：完整 study set JSON 與建立時間。
