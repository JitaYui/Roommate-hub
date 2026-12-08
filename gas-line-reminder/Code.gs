/**
 * 共居生活管家 — Google Apps Script + LINE Bot 定時推播提醒
 *
 * 功能：
 * 1. 每日定時讀取 Firestore (`households/{ROOM_CODE}`) 最新狀態
 * 2. 彙整「今日／逾期家事」、「缺貨／偏低物資」、「未結清帳款與建議轉帳」
 * 3. 透過 LINE Messaging API Push Message 推播至室友 LINE 群組
 * 4. 內建 Webhook (`doPost`)：在群組輸入「!id」即可自動回覆該群組的 Group ID
 *
 * 免費額度說明：
 * - Google Apps Script：個人 Google 帳號免費使用
 * - LINE Messaging API：免費方案每月提供 200 則 Push 訊息（每日 1 則約 30 則/月，非常充裕）
 */

const CONFIG = {
  // 已預先填入您專案的 Firebase 設定
  FIREBASE_PROJECT_ID: 'roommate-bulletin-board',
  // 若您的房間代碼不是預設值，請改成您的 ?room=xxx 代碼
  ROOM_CODE: 'my-roommate-home',
  // 網頁網址（會附在提醒訊息底部方便室友點擊）
  APP_URL: 'https://jitayui.github.io/Roommate-hub/',
  // 若當天沒有任何待辦/缺貨/未結帳款，是否仍要發送「一切正常」訊息
  SEND_EVEN_IF_EMPTY: false,
  // 週期性帳款提醒：僅在每週幾或每月幾號顯示帳款摘要（設為 true 則每天只要有未結清就附帶）
  INCLUDE_BILLS_DAILY: true,
};

/**
 * 取得保存在 GAS 指令碼屬性（Script Properties）中的機密設定，
 * 若尚未設定則退回下方預設字串。
 * 建議在 GAS 左側「專案設定 (齒輪) → 指令碼屬性」新增：
 * - LINE_CHANNEL_ACCESS_TOKEN
 * - LINE_TARGET_ID
 * - ROOM_CODE (選填，可覆蓋 CONFIG.ROOM_CODE)
 */
function getSecret_(key, fallback = '') {
  const prop = PropertiesService.getScriptProperties().getProperty(key);
  return (prop && prop.trim()) ? prop.trim() : fallback;
}

/**
 * 主函式：建立「時間驅動觸發條件」每日定時執行此函式
 */
function sendDailyReminder() {
  const token = getSecret_('LINE_CHANNEL_ACCESS_TOKEN');
  const targetId = getSecret_('LINE_TARGET_ID');
  const roomCode = getSecret_('ROOM_CODE', CONFIG.ROOM_CODE);

  if (!token || !targetId) {
    throw new Error('請先在「專案設定 → 指令碼屬性」設定 LINE_CHANNEL_ACCESS_TOKEN 與 LINE_TARGET_ID');
  }

  const state = fetchFirestoreRoom_(CONFIG.FIREBASE_PROJECT_ID, roomCode);
  if (!state) {
    Logger.log(`找不到房間資料：households/${roomCode}`);
    return;
  }

  const message = buildReminderMessage_(state, roomCode);
  if (!message) {
    Logger.log('今日無待辦家事、缺貨或未結帳款，略過推播。');
    return;
  }

  pushLineMessage_(token, targetId, message);
  Logger.log('已成功推播 LINE 提醒：\n' + message);
}

/**
 * 手動測試用：可在編輯器上方選取此函式後按「執行」立即測試推播
 */
function testPushReminder() {
  sendDailyReminder();
}

/**
 * Webhook 接收端（部署為網頁應用程式後使用）：
 * 在 LINE 群組輸入「!id」或「!群組id」，機器人會回覆該群組的 groupId。
 */
function doPost(e) {
  try {
    const token = getSecret_('LINE_CHANNEL_ACCESS_TOKEN');
    const body = JSON.parse(e.postData.contents);
    const events = body.events || [];

    events.forEach(ev => {
      if (ev.type === 'message' && ev.message && ev.message.type === 'text') {
        const text = (ev.message.text || '').trim().toLowerCase();
        if (text === '!id' || text === '!群組id' || text === '/id') {
          const src = ev.source || {};
          const id = src.groupId || src.roomId || src.userId || '未知';
          const kind = src.groupId ? '群組 Group ID' : (src.roomId ? '多人聊天室 Room ID' : '個人 User ID');
          replyLineMessage_(token, ev.replyToken, `📌 ${kind}：\n${id}`);
        }
      }
    });
  } catch (err) {
    Logger.log('doPost error: ' + err);
  }
  return ContentService.createTextOutput(JSON.stringify({ status: 'ok' }))
    .setMimeType(ContentService.MimeType.JSON);
}

// =========================================================
// Firestore REST API 讀取與解析
// =========================================================

function fetchFirestoreRoom_(projectId, roomCode) {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/households/${encodeURIComponent(roomCode)}`;
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  const code = res.getResponseCode();

  if (code === 404) return null;
  if (code !== 200) {
    throw new Error(`讀取 Firestore 失敗 (HTTP ${code})：${res.getContentText()}`);
  }

  const json = JSON.parse(res.getContentText());
  return parseFirestoreFields_(json.fields || {});
}

function parseFirestoreFields_(fields) {
  const out = {};
  Object.keys(fields).forEach(k => {
    out[k] = parseFirestoreValue_(fields[k]);
  });
  return out;
}

function parseFirestoreValue_(val) {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const arr = val.arrayValue.values || [];
    return arr.map(parseFirestoreValue_);
  }
  if ('mapValue' in val) {
    return parseFirestoreFields_(val.mapValue.fields || {});
  }
  return null;
}

// =========================================================
// 提醒內容組裝
// =========================================================

function buildReminderMessage_(state, roomCode) {
  const today = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
  const roommates = Array.isArray(state.roommates) ? state.roommates : [];
  const nameMap = {};
  roommates.forEach(r => { nameMap[r.id] = r.name || '未命名'; });

  const sections = [];

  // 1. 家事提醒（未完成且已逾期或今日到期）
  const chores = Array.isArray(state.chores) ? state.chores : [];
  const dueChores = chores
    .filter(c => !c.done && c.dueDate && c.dueDate <= today)
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));

  if (dueChores.length > 0) {
    const lines = dueChores.map(c => {
      const who = nameMap[c.assigneeId] || '未指派';
      const tag = c.dueDate < today ? `⚠️ 已逾期 (${c.dueDate})` : '📌 今日';
      return `• ${tag} ${c.title} → ${who}`;
    });
    sections.push(`🧹【家事待辦提醒】\n${lines.join('\n')}`);
  }

  // 2. 物資缺貨／偏低提醒
  const inventory = Array.isArray(state.inventory) ? state.inventory : [];
  const lowItems = inventory.filter(i =>
    i.status === 'out' ||
    i.status === 'low' ||
    Number(i.quantity || 0) <= Number(i.minThreshold || 0)
  );

  if (lowItems.length > 0) {
    const lines = lowItems.map(i => {
      const isOut = i.status === 'out' || Number(i.quantity || 0) <= 0;
      const icon = isOut ? '❌ 缺貨' : '⚠️ 偏低';
      return `• ${icon} ${i.name}（剩 ${i.quantity || 0} ${i.unit || ''}）`;
    });
    sections.push(`📦【物資補貨提醒】\n${lines.join('\n')}`);
  }

  // 3. 未結清帳款摘要
  if (CONFIG.INCLUDE_BILLS_DAILY) {
    const bills = Array.isArray(state.bills) ? state.bills : [];
    const unsettled = bills.filter(b => !b.settled);
    if (unsettled.length > 0) {
      const { transfers, unsettledTotal } = computeSettlements_(roommates, unsettled);
      const transferLines = transfers.map(t =>
        `• ${nameMap[t.from] || t.from} → ${nameMap[t.to] || t.to}：NT$ ${t.amount.toLocaleString()}`
      );
      let billText = `💰【未結清帳款】共 ${unsettled.length} 筆，合計 NT$ ${Math.round(unsettledTotal).toLocaleString()}`;
      if (transferLines.length > 0) {
        billText += `\n建議轉帳：\n${transferLines.join('\n')}`;
      }
      sections.push(billText);
    }
  }

  if (sections.length === 0) {
    if (!CONFIG.SEND_EVEN_IF_EMPTY) return null;
    sections.push('✨ 今日家事皆已完成、物資充足且無未結清帳款！');
  }

  const link = `${CONFIG.APP_URL}?room=${encodeURIComponent(roomCode)}`;
  return `🏠 共居生活管家每日提醒（${today}）\n\n${sections.join('\n\n')}\n\n🔗 開啟管家：${link}`;
}

function computeSettlements_(roommates, unsettledBills) {
  const balances = {};
  roommates.forEach(r => { balances[r.id] = 0; });

  let unsettledTotal = 0;
  unsettledBills.forEach(b => {
    const amt = Number(b.amount) || 0;
    unsettledTotal += amt;
    if (balances[b.payerId] === undefined) balances[b.payerId] = 0;
    balances[b.payerId] += amt;

    const splits = b.splits || {};
    Object.keys(splits).forEach(uidKey => {
      if (balances[uidKey] === undefined) balances[uidKey] = 0;
      balances[uidKey] -= Number(splits[uidKey]) || 0;
    });
  });

  const creditors = [];
  const debtors = [];
  Object.keys(balances).forEach(id => {
    const rounded = Math.round(balances[id]);
    if (rounded > 1) creditors.push({ id, amount: rounded });
    else if (rounded < -1) debtors.push({ id, amount: -rounded });
  });

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const amt = Math.min(d.amount, c.amount);
    if (amt > 0) transfers.push({ from: d.id, to: c.id, amount: amt });
    d.amount -= amt;
    c.amount -= amt;
    if (d.amount <= 0) i++;
    if (c.amount <= 0) j++;
  }

  return { transfers, unsettledTotal };
}

// =========================================================
// LINE Messaging API 呼叫
// =========================================================

function pushLineMessage_(token, to, text) {
  const url = 'https://api.line.me/v2/bot/message/push';
  const payload = {
    to: to,
    messages: [{ type: 'text', text: text }],
  };
  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error(`LINE Push 失敗 (HTTP ${code})：${res.getContentText()}`);
  }
}

function replyLineMessage_(token, replyToken, text) {
  if (!token || !replyToken) return;
  const url = 'https://api.line.me/v2/bot/message/reply';
  const payload = {
    replyToken: replyToken,
    messages: [{ type: 'text', text: text }],
  };
  UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
}
