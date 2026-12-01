# 作業小森林・方案 B 上架步驟

白板打開「學生畫面」，老師用手機或電腦打開「老師管理」，資料存在 Firebase 雲端，兩邊會即時同步。

| 檔案 | 用途 |
|---|---|
| `index.html` | 首頁（選擇學生畫面或老師管理） |
| `student.html` | 學生畫面：給白板用，只能看、看不到備註，預設開啟注音 |
| `teacher.html` | 老師管理：要用 Google 帳號登入才能使用 |
| `cloud.js` | 雲端同步程式（不用修改） |
| `animals.css` | 動物頭像圖片（不用修改） |
| `firebase-config.js` | **要修改**：貼上你的 Firebase 設定 |
| `firestore.rules` | **要複製**：貼到 Firebase 的安全規則 |

> ⚠ 這些檔案要放上網站才能用。直接在電腦上雙擊打開 html，會一直停在「載入中」。

---

## 步驟 1：上傳到 GitHub，開啟網站（約 10 分鐘）

1. 到 <https://github.com> 註冊帳號，並登入。
   記下你的**帳號名稱**，以下假設是 `myname`。
2. 點右上角 **＋** →「**New repository**」。
   - Repository name：`homework-forest`
   - 選 **Public**（免費的 GitHub Pages 需要公開）
   - 按「**Create repository**」
3. 在新頁面點「**uploading an existing file**」（或「Add file」→「Upload files」）。
4. 把資料夾裡**所有檔案**（不是整個資料夾）一起拖進去，包括 `index.html`、`student.html`、`teacher.html`、`cloud.js`、`animals.css`、`firebase-config.js`、`firestore.rules`、`README.md`。
   拖完後按下方綠色的「**Commit changes**」。
5. 點上方「**Settings**」→ 左邊選單「**Pages**」。
   - Source 選「**Deploy from a branch**」
   - Branch 選「**main**」，資料夾選「**/ (root)**」，按「**Save**」
6. 等 1～2 分鐘，重新整理這一頁，上方會出現網址：
   `https://myname.github.io/homework-forest/`
   打開後看到首頁就成功了。現在點進去會顯示「還沒有設定 Firebase」，這是正常的。

---

## 步驟 2：建立 Firebase 專案，取得設定（約 10 分鐘）

1. 到 <https://console.firebase.google.com>，用你的 Google 帳號登入。
2. 按「**建立專案**」（Create a project）。
   - 名稱填 `homework-forest`（或任何名字）
   - Google Analytics 可以**關閉**，它不是必要的
   - 按「建立專案」，等它跑完，按「繼續」
3. 在專案首頁點 **`</>`**（網頁）圖示，新增網頁應用程式。
   - 暱稱填 `作業小森林`
   - **不用**勾選 Firebase Hosting
   - 按「註冊應用程式」
4. 畫面會出現一段程式碼，找到這段：
   ```js
   const firebaseConfig = {
     apiKey: "AIza....",
     authDomain: "homework-forest-xxxx.firebaseapp.com",
     projectId: "homework-forest-xxxx",
     storageBucket: "...",
     messagingSenderId: "...",
     appId: "..."
   };
   ```
   先把它複製起來（或保持這個分頁開著），第 4 步會用到。

---

## 步驟 3：開啟資料庫和 Google 登入

**A. 建立資料庫**
1. 左邊選單「**建構**（Build）」→「**Firestore Database**」→「**建立資料庫**」。
2. 位置選 **asia-east1（台灣）**，按下一步。
3. 選「**以正式版模式啟動**」（production mode），按「建立」。

**B. 開啟 Google 登入**
1. 左邊選單「**建構**」→「**Authentication**」→「**開始使用**」。
2. 「登入方式」分頁 → 點「**Google**」→ 打開「啟用」→ 選你的 Email 當支援信箱 →「儲存」。

**C. 允許你的 GitHub 網址登入**
1. 在 Authentication 裡點「**設定**」分頁 →「**已授權網域**」。
2. 按「**新增網域**」，填入 `myname.github.io`（換成你的帳號，**不要**加 `https://` 和後面的 `/homework-forest/`）→「新增」。

---

## 步驟 4：把 Firebase 設定貼到 GitHub

1. 回到 GitHub 的 `homework-forest`，點開 `firebase-config.js`。
2. 點右上角的 **✏️ 鉛筆**（Edit this file）。
3. 把 `"請貼上"` 換成步驟 2 拿到的內容，例如：
   ```js
   export const firebaseConfig = {
     apiKey: "AIza....",
     authDomain: "homework-forest-xxxx.firebaseapp.com",
     projectId: "homework-forest-xxxx",
     storageBucket: "homework-forest-xxxx.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abcdef"
   };
   ```
   引號和逗號要保留。
4. 按右上角「**Commit changes...**」→ 再按一次「**Commit changes**」。
5. 等 1～2 分鐘讓網站更新。

---

## 步驟 5：貼上安全規則

這一步讓**每位老師只能管理自己的班級**，學生畫面只能看。

1. Firebase 左邊選單「**資料庫和儲存空間**」`>` →「**Firestore**」→ 上方點「**規則**」分頁。
2. 在編輯框按 **Ctrl + A** 全選 → **Delete** 刪掉原本的內容。
3. 打開本專案的 `firestore.rules`，複製**全部內容**貼進去（不需要修改任何字）。
4. 按「**發布**」。
5. 打開 `https://myname.github.io/homework-forest/teacher.html`，按「**使用 Google 帳號登入**」，看到「建立第一個班級」就完成了 🎉

---

## 步驟 6：開始使用

- **老師手機／電腦**：書籤存 `https://myname.github.io/homework-forest/teacher.html`
  - **其他老師也用同一個網址**：用自己的 Google 帳號登入，就能建立自己的班級，彼此看不到對方的班級
  - 建立班級、新增作業、快速登記，用法和之前一樣
  - 右上角會顯示「☁ 已同步」
  - 有舊資料的話：舊版的「設定 → 完整 JSON 備份」下載備份檔，再到新版的「設定 → 匯入還原」
- **教室白板**：在老師頁面按「**🖥 學生畫面**」或「設定 → 複製學生畫面網址」，在白板瀏覽器打開
  - 按「⛶ 全螢幕」，注音預設是開的
  - 老師在手機登記後，白板幾秒內就會自動更新，不用重新整理
  - 「還沒完成的作業」：只列出還沒交、要補寫、要訂正的座號
  - 「查我的座號」：小朋友按自己的號碼看自己的作業，30 秒後自動回到選號畫面
  - 「每份作業」：全班狀態一覽

---

## 常見問題

**Q：登入時出現「這個網址還沒加入已授權網域」**
回到步驟 3-C，確認網域是 `myname.github.io`（沒有 https、沒有斜線）。

**Q：一直顯示「還沒有設定 Firebase」**
檢查 `firebase-config.js` 的引號、逗號是否完整，存檔後等 1～2 分鐘，再按 Ctrl+F5 強制重新整理。

**Q：存檔時出現「權限不足」**
Firebase 的規則還是舊版，請照步驟 5 換成最新的 firestore.rules，並按「發布」。

**Q：其他人可以看到資料嗎？**
- 其他老師登入後，**只看得到自己建立的班級**，看不到也改不了你的班級。
- 學生畫面要有「班級網址」（網址最後的 `?c=一串代碼`）才看得到那一班，可以看到班級名稱、座號和繳交狀態（沒有姓名）。
- **備註只有建立班級的老師看得到**。

**Q：要花錢嗎？**
Firebase 免費方案（Spark）每天有 5 萬次讀取、2 萬次寫入，一個班級使用綽綽有餘，不需要綁信用卡。GitHub Pages 也免費。

**Q：網路斷掉怎麼辦？**
老師頁面會先把修改存在裝置上，右上角顯示「離線中」，連回網路後自動上傳。白板會顯示最後一次的資料。

**Q：別的老師要怎麼用？**
直接把 `teacher.html` 的網址傳給對方，請他用自己的 Google 帳號登入、建立自己的班級即可，不用改任何設定。
注意：所有老師的資料都存在你的 Firebase 免費額度裡，一般幾個班級使用不會超過。
