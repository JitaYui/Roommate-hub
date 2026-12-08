# 共居生活管家 — Google Apps Script + LINE Bot 定時提醒設定指南

透過 **Google Apps Script（免費）+ LINE Messaging API（免費方案每月 200 則推播）**，每天定時從 Firestore 讀取室友資料，自動把「今日／逾期家事」、「缺貨／偏低物資」與「未結清帳款」推播到 LINE 群組。

---

## 第一步：建立 LINE Bot（Messaging API）

1. 前往 [LINE Developers Console](https://developers.line.biz/console/)，使用您的 LINE 帳號登入。
2. 建立一個 **Provider**（例如 `Roommate Hub`），接著在底下建立一個 **Messaging API Channel**（例如取名「共居生活管家」）。
3. 進入該 Channel 的 **Messaging API** 分頁：
   - 捲動到最下方，點擊 **Channel access token (long-lived)** 的 **Issue** 產生 Token 並複製保存。
   - 找到 **Allow bot to join group chats（允許機器人加入群組）**，確認為 **Enabled**。
   - 建議將 **Auto-reply messages（自動回覆訊息）** 關閉（Disabled），避免群組每次講話都被官方預設罐頭訊息回覆。
4. 用手機掃描該頁面的 **QR Code** 將機器人加為好友，並**邀請機器人加入您的室友 LINE 群組**。

---

## 第二步：建立 Google Apps Script 專案

1. 前往 [Google Apps Script](https://script.google.com/)，點擊 **新專案（New project）**。
2. 將本資料夾的 [`Code.gs`](./Code.gs) 內容完整複製貼上取代預設的 `Code.gs`，並按 `Ctrl + S` 存檔。
3. 若您的房間代碼不是預設的 `my-roommate-home`，請修改 `Code.gs` 第 17 行的 `ROOM_CODE`（或在下方指令碼屬性設定 `ROOM_CODE`）。

---

## 第三步：取得 LINE 群組 ID（Group ID）

1. 在 Google Apps Script 右上角點擊 **部署 → 新增部署作業**。
2. 類型選擇 **網頁應用程式（Web app）**：
   - **執行身分**：我（Me）
   - **誰可以存取**：**所有人（Anyone）**
3. 點擊 **部署** 並完成 Google 授權，複製產生的 **網頁應用程式網址（Web app URL）**。
4. 先在 GAS 左側選單點擊 **專案設定（齒輪圖示）→ 指令碼屬性 → 新增指令碼屬性**：
   - `LINE_CHANNEL_ACCESS_TOKEN`：貼上第一步取得的 Channel access token
5. 回到 **LINE Developers Console → Messaging API** 分頁：
   - 在 **Webhook URL** 貼上剛剛複製的 Web app URL 並按 **Update**。
   - 開啟 **Use webhook** 開關。
6. 在您的 **室友 LINE 群組** 輸入 `!id`：
   - 機器人會回覆 `📌 群組 Group ID：Cxxxxxxxx...`，將這串 `C...` 開頭的 ID 複製起來。
7. 回到 GAS **專案設定 → 指令碼屬性 → 新增指令碼屬性**：
   - `LINE_TARGET_ID`：貼上剛才取得的 `Cxxxxxxxx...` 群組 ID。

---

## 第四步：測試並設定每日定時推播

1. 回到 GAS 編輯器，上方函式下拉選單選擇 **`testPushReminder`**，點擊 **執行**。
   - 若設定正確，室友 LINE 群組就會立刻收到一則共居生活管家提醒！
2. 設定每天自動推播：
   - 點擊 GAS 左側選單的 **觸發條件（鬧鐘圖示）→ 新增觸發條件**。
   - **選擇要執行的函式**：`sendDailyReminder`
   - **選取活動來源**：`時間驅動`
   - **選取時間型觸發條件類型**：`日計時器`
   - **選取時段**：例如 `上午 8 點到 9 點`（或 `晚上 8 點到 9 點` 提醒倒垃圾）
   - 按下 **儲存** 即可完成！

---

## 常見問題

- **為什麼沒有收到推播？**
  - 預設若當天「沒有到期或逾期家事」、「沒有缺貨或偏低物資」且「沒有未結清帳款」，會自動略過不發送以免洗版。若想每天都發送，可將 `Code.gs` 中的 `SEND_EVEN_IF_EMPTY` 改為 `true`。
- **免費額度夠用嗎？**
  - LINE Messaging API 免費方案每月提供 200 則主動推播（Push Message），每天發 1 則提醒一個月僅約 30 則，完全免費。
