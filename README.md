# 共居生活管家 — 免費 Firebase 雲端同步與部署指南

這個資料夾已經為您準備好完整的檔案，可以直接免費部署到 **Firebase Hosting + Firestore**（Spark 免費方案，**不需付費、不需綁定信用卡**）。

---

## 第一步：建立免費 Firebase 專案與 Firestore 資料庫

1. 前往 [Firebase Console](https://console.firebase.google.com/) 並登入 Google 帳號。
2. 點擊 **建立專案（Create a project）**，輸入專案名稱（例如 `my-roommate-hub`），確認方案為 **Spark（免費）**。
3. 左側選單點 **Build（建置）→ Firestore Database → Create database**：
   - 位置選擇離台灣最近的 `asia-east1 (Taiwan)` 或 `asia-northeast1`。
   - 先選擇 **Start in test mode（測試模式）** 即可開始使用（或使用本資料夾附帶的 `firestore.rules`）。
4. 回到 **專案總覽（Project Overview）**，點擊網頁圖示 **`</>`** 新增一個「網頁應用程式」，取得您的 `firebaseConfig` 物件。

---

## 第二步：連結您的 Firebase

您有兩種方式可以啟用雲端同步（擇一即可）：

### 方法 A：免改程式碼（最簡單）
1. 直接將整個 `roommate-hub` 資料夾部署上線（見第三步）。
2. 打開網頁後點擊右上角 **「☁️ 雲端同步」**，貼上您的 `firebaseConfig` 與自訂的 **房間代碼**（例如 `taipei-5f-8899`），按下「儲存並連線」。
3. 點擊 **「📋 複製室友邀請連結」** 傳到 LINE 群組，室友打開連結就會自動帶入設定並即時同步！

### 方法 B：寫進 `index.html`（最推薦）
1. 用文字編輯器打開 `index.html`，找到第 86 行左右的 `const DEFAULT_FIREBASE_CONFIG = null;`。
2. 將 `null` 替換成您從 Firebase 複製的 `firebaseConfig` 物件並存檔後再部署。
3. 這樣室友只要打開網址（或 `?room=您的房間代碼`）就會自動連線，不需要傳長長的設定連結。

---

## 第三步：免費部署上線（任選一種）

### 選項 1：使用 Firebase Hosting（官方免費託管）
在本機電腦安裝 Node.js 後，於 `roommate-hub` 資料夾執行：
```bash
npm install -g firebase-tools
firebase login
firebase deploy
```
部署完成後終端機會顯示您的公開網址（例如 `https://my-roommate-hub.web.app`）。

### 選項 2：使用 Netlify Drop / Cloudflare Pages（免指令拖曳上傳）
將 `roommate-hub` 資料夾直接拖曳到 [Netlify Drop](https://app.netlify.com/drop) 或 Cloudflare Pages，幾秒鐘即可取得公開網址。
