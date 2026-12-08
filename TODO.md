# 待辦事項（TODO）

## 1. 設定 Google Apps Script + LINE Bot 定時推播提醒
- **相關檔案**：[`gas-line-reminder/Code.gs`](./gas-line-reminder/Code.gs)、[`gas-line-reminder/README.md`](./gas-line-reminder/README.md)
- **目標**：每天定時從 Firestore 讀取家事待辦、缺貨/偏低物資與未結清帳款，自動推播至室友 LINE 群組。
- **執行步驟**：
  - [ ] 至 LINE Developers Console 建立 Messaging API Channel，取得 `Channel access token` 並將機器人加入室友群組
  - [ ] 至 Google Apps Script 建立專案並貼上 `gas-line-reminder/Code.gs`
  - [ ] 部署為 Web App 並在 LINE 群組輸入 `!id` 取得 `Group ID`
  - [ ] 在 GAS「專案設定 → 指令碼屬性」填入 `LINE_CHANNEL_ACCESS_TOKEN` 與 `LINE_TARGET_ID`
  - [ ] 執行 `testPushReminder` 測試推播，並建立每日「時間驅動」觸發條件執行 `sendDailyReminder`
