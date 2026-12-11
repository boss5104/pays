/**
 * Smart Expense Tracker — ตัวเชื่อม Google Sheets (Google Apps Script)
 *
 * วิธีติดตั้ง (ทำครั้งเดียว):
 *  1. สร้าง Google Sheets ใหม่ (https://sheets.new) — ไฟล์จะอยู่ใน Google Drive ของคุณ
 *  2. เมนู "ส่วนขยาย" → "Apps Script" → ลบโค้ดเดิมทิ้ง แล้ววางโค้ดทั้งหมดนี้ → กดบันทึก
 *  3. กด "ทำให้ใช้งานได้" → "การทำให้ใช้งานได้รายการใหม่" → เลือกประเภท "เว็บแอป"
 *       - เรียกใช้ในฐานะ: ฉัน (Me)
 *       - ผู้ที่มีสิทธิ์เข้าถึง: ทุกคน (Anyone)
 *     แล้วกด "ทำให้ใช้งานได้" และอนุญาตสิทธิ์
 *     (ถ้าขึ้นว่า "Google ยังไม่ได้ยืนยันแอปนี้" ให้กด "ขั้นสูง" → "ไปที่ ... (ไม่ปลอดภัย)" — เป็นสคริปต์ของคุณเอง)
 *  4. คัดลอก "URL ของเว็บแอป" (ลงท้ายด้วย /exec) ไปวางในแอป Smart Expense
 *
 * ถ้าแก้โค้ดนี้ภายหลัง ต้อง "ทำให้ใช้งานได้" → "จัดการการทำให้ใช้งานได้" → แก้ไข → เวอร์ชันใหม่ ทุกครั้ง
 */

// (ไม่บังคับ) ตั้งรหัสลับ เช่น 'my-secret-123' แล้วกรอกรหัสเดียวกันในแอป
// เพื่อให้คนที่รู้แค่ URL อ่าน/เขียนข้อมูลไม่ได้
const SECRET = '';

const FIXED_SHEET = 'ค่าใช้จ่ายประจำ';
const INCOME_SHEET = 'รายได้';
const LOAN_SHEET = 'ผ่อนชำระ';
const LOAN_PAY_SHEET = 'งวดผ่อน';
const SAV_ACC_SHEET = 'บัญชีเงินฝาก';
const SAV_TX_SHEET = 'รายการฝากเงิน';
const LEDGER_SHEET = 'รายรับรายจ่าย';
const META_SHEET = '_meta';
const FIXED_HEADERS = ['เดือน (ปปปป-ดด)', 'รายการ', 'จำนวนเงิน (บาท)', 'จ่ายแล้ว', 'id'];
const INCOME_HEADERS = ['รายการ', 'จำนวนเงิน (บาท)', 'id', 'ใช้แล้ว (เดือน)'];
const LOAN_HEADERS = ['รายการผ่อน', 'ไอคอน', 'จำนวนงวด (เดือน)', 'ค่างวดปกติ (บาท)', 'งวดแรก (ปปปป-ดด)', 'ครบกำหนดทุกวันที่', 'หมายเหตุ', 'id', 'ค่าใช้จ่ายเพิ่มต่องวด (ค่าอะไร=บาท; …)', 'จ่ายจริงต่องวด (บาท)', 'ค่างวดงวดแรก (บาท — ว่าง = เท่าค่างวดปกติ)'];
const LOAN_PAY_HEADERS = ['รายการผ่อน', 'งวดที่', 'ครบกำหนด', 'จ่ายแล้ว', 'วันที่จ่าย', 'หมายเหตุ', 'id รายการผ่อน', 'จ่ายจริง (บาท)', 'ค่างวดที่จ่าย (บาท)', 'ค่าอะไรเพิ่มงวดนี้ (ค่าอะไร=บาท; … / - = ไม่มี)'];
const SAV_ACC_HEADERS = ['ฝากเงินอะไร (บัญชี / เป้าหมาย)', 'ไอคอน', 'เป้าหมาย (บาท)', 'หมายเหตุ', 'id', 'ประเภทเงินฝาก', 'ฝากต่อเดือน (บาท)'];
const SAV_TX_HEADERS = ['วันที่', 'ประเภท', 'บัญชี', 'จำนวนเงิน (บาท)', 'หมายเหตุ', 'id', 'id บัญชี'];
// ปรับยอด: + เพิ่ม / − ลด จากยอดของรายการ (เช่น เงินเดือน −120 ค่าข้าว) · เงินเข้า-ออก: + เงินเข้า / − เงินออก
const LEDGER_HEADERS = ['วันที่', 'หมวด', 'จากรายการ', 'ค่าอะไร / หมายเหตุ', 'ปรับยอด (บาท)', 'เงินเข้า-ออก (บาท)', 'เดือน (ปปปป-ดด)', 'id', 'id รายการ', 'ประเภท', 'เวลาบันทึก'];
// ประเภทรายการรับ-จ่าย (v9) — แอปอ่านประเภทจาก id ได้ด้วย คอลัมน์นี้มีไว้ให้อ่านในชีตง่ายขึ้น
const LEDGER_TYPES = { adj: 'ปรับยอด', open: 'ตั้งยอดเงินคงเหลือ', recv: 'รับเงิน (ติ๊กรายรับ)', pay: 'จ่ายค่าใช้จ่าย', loan: 'จ่ายค่างวด', spend: 'รายจ่ายอื่น ๆ', earn: 'รายรับอื่น ๆ' };
// ก่อนเขียนทับแผ่นงานที่แถวลดลงมาก จะคัดลอกแผ่นงานเดิมเก็บไว้ (ซ่อนอยู่ ชื่อขึ้นต้นด้วย "สำรอง ") เก็บล่าสุด 10 ชุด
const BACKUP_PREFIX = 'สำรอง ';
const BACKUP_KEEP = 10;
const DATA_SHEETS = [FIXED_SHEET, INCOME_SHEET, LOAN_SHEET, LOAN_PAY_SHEET, SAV_ACC_SHEET, SAV_TX_SHEET, LEDGER_SHEET];
// แอปใช้ตรวจว่าเป็นโค้ดเวอร์ชันใหม่
//   v2: ช่องติ๊ก "ใช้แล้ว" ของรายรับ + อัปเดตอัตโนมัติ · v3: ผ่อนชำระ + เงินฝาก
//   v4: ผ่อน — ค่าใช้จ่ายเพิ่ม/จ่ายจริง · เงินฝาก — ประเภท/ฝากต่อเดือน
//   v5: ผ่อน — ค่างวดงวดแรก (ต่างจากงวดอื่นได้) · v6: ลงจ่ายแยกรายงวด
//   v7: ตารางรายรับรายจ่าย (ปรับยอด +/− ของรายรับ/ค่าใช้จ่าย พร้อมระบุค่าอะไร)
//   v8: ซิงก์เร็วขึ้น — เก็บเวลาแก้ไขแยกตามหมวด แอปโหลด/บันทึกเฉพาะหมวดที่เปลี่ยน ไม่ต้องอ่าน-เขียนทุกแผ่นงานทุกครั้ง
//   v9: ยอดเงินคงเหลือ — รายการรับ-จ่ายมีประเภท (ตั้งยอด · รับเงิน · จ่าย · รายจ่ายอื่น ๆ) + เวลาบันทึก
//       และสำรองแผ่นงานอัตโนมัติก่อนเขียนทับ ถ้าข้อมูลลดลงมาก (กันข้อมูลหาย)
const VERSION = 9;

// หมวดข้อมูล → แผ่นงานที่เกี่ยวข้อง (แอปขอโหลด/บันทึกเป็นหมวด)
const SECTIONS = {
  fixed: [FIXED_SHEET],
  incomes: [INCOME_SHEET],
  loans: [LOAN_SHEET, LOAN_PAY_SHEET],
  sav: [SAV_ACC_SHEET, SAV_TX_SHEET],
  ledger: [LEDGER_SHEET]
};
const SECTION_NAMES = Object.keys(SECTIONS);

function doGet(e) {
  return respond_(handle_((e && e.parameter) || {}));
}

function doPost(e) {
  let body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return respond_({ ok: false, error: 'bad json' });
  }
  return respond_(handle_(Object.assign({}, (e && e.parameter) || {}, body)));
}

function handle_(p) {
  try {
    if (SECRET && String(p.key || '') !== SECRET) return { ok: false, error: 'unauthorized' };
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    switch (p.action || 'load') {
      case 'ping': // เบา ๆ: แอปเรียกทุก 15 วินาทีเพื่อตรวจว่ามีการแก้ไขจากเครื่องอื่นหรือไม่
        return { ok: true, updatedAt: getUpdatedAt_(ss), stamps: getStamps_(ss), version: VERSION };
      case 'load': {
        // only=fixed,loans → อ่านเฉพาะหมวดที่ขอ (ไม่ระบุ = ทุกหมวด)
        const only = String(p.only || '').split(',').filter(function (x) { return SECTIONS[x]; });
        const data = readAll_(ss, only.length ? only : SECTION_NAMES);
        return { ok: true, data: data, stamps: getStamps_(ss), sheetUrl: ss.getUrl(), sheetName: ss.getName(), version: VERSION };
      }
      case 'save': {
        const lock = LockService.getScriptLock();
        lock.waitLock(20000);
        try {
          const at = writeAll_(ss, p.data || {});
          return { ok: true, updatedAt: at, stamps: getStamps_(ss), sheetUrl: ss.getUrl(), sheetName: ss.getName(), version: VERSION };
        } finally {
          lock.releaseLock();
        }
      }
      default:
        return { ok: false, error: 'unknown action' };
    }
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}

function respond_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ถ้าแก้ข้อมูลในชีตด้วยมือ ให้บันทึกเวลาแก้ไข เพื่อให้แอปดึงข้อมูลใหม่ไปใช้
function onEdit(e) {
  const name = e && e.range && e.range.getSheet().getName();
  if (DATA_SHEETS.indexOf(name) < 0) return;
  const sec = SECTION_NAMES.filter(function (k) { return SECTIONS[k].indexOf(name) >= 0; });
  setUpdatedAt_(e.source, Date.now(), sec);
}

// (ไม่บังคับ) กดรันฟังก์ชันนี้ในหน้า Apps Script เพื่อสร้างแผ่นงานและอนุญาตสิทธิ์ล่วงหน้า
function setup() {
  readAll_(SpreadsheetApp.getActiveSpreadsheet());
}

// ---------------- อ่าน / เขียนข้อมูล ----------------

function readAll_(ss, secs) {
  secs = secs || SECTION_NAMES;
  const tz = ss.getSpreadsheetTimeZone();
  const out = { updatedAt: getUpdatedAt_(ss) };
  if (secs.indexOf('fixed') >= 0) out.fixedExpenses = readFixed_(ss, tz);
  if (secs.indexOf('incomes') >= 0) out.customIncomes = readIncomes_(ss, tz);
  if (secs.indexOf('loans') >= 0) out.loans = readLoans_(ss, tz);
  if (secs.indexOf('sav') >= 0) { const sv = readSav_(ss, tz); out.savAccounts = sv.savAccounts; out.savTx = sv.savTx; }
  if (secs.indexOf('ledger') >= 0) out.ledger = readLedger_(ss, tz);
  return out;
}

function readFixed_(ss, tz) {
  return readRows_(getSheet_(ss, FIXED_SHEET, FIXED_HEADERS), FIXED_HEADERS.length, 4)
    .map(function (r) {
      return {
        id: r.id,
        month: toMonth_(r.v[0], tz),
        name: String(r.v[1]).trim(),
        amount: toNum_(r.v[2]),
        paid: r.v[3] === true || String(r.v[3]).toUpperCase() === 'TRUE'
      };
    })
    .filter(function (x) { return x.name && x.month; });
}

function readIncomes_(ss, tz) {
  return readRows_(getSheet_(ss, INCOME_SHEET, INCOME_HEADERS), INCOME_HEADERS.length, 2)
    .map(function (r) {
      return { id: r.id, name: String(r.v[0]).trim(), amount: toNum_(r.v[1]), used: toMonthList_(r.v[3], tz) };
    })
    .filter(function (x) { return x.name; });
}

function readLoans_(ss, tz) {
  // ---- ผ่อนชำระ: ข้อมูลรายการอยู่แผ่นงาน "ผ่อนชำระ" และสถานะแต่ละงวดอยู่แผ่นงาน "งวดผ่อน" ----
  const loans = readRows_(getSheet_(ss, LOAN_SHEET, LOAN_HEADERS), LOAN_HEADERS.length, 7)
    .map(function (r) {
      return {
        id: r.id, name: String(r.v[0]).trim(), icon: String(r.v[1] || '').trim(), months: toNum_(r.v[2]),
        amount: toNum_(r.v[3]), start: toMonth_(r.v[4], tz), dueDay: toNum_(r.v[5]), note: String(r.v[6] || ''),
        extras: parseExtras_(r.v[8]), first: String(r.v[10]).trim() === '' ? null : toNum_(r.v[10]), pays: []
      };
    })
    .filter(function (x) { return x.name; });
  const loanById = {}, loanByName = {};
  loans.forEach(function (l) { loanById[l.id] = l; if (!loanByName[l.name]) loanByName[l.name] = l; });
  readValues_(getSheet_(ss, LOAN_PAY_SHEET, LOAN_PAY_HEADERS), LOAN_PAY_HEADERS.length).forEach(function (v) {
    const l = loanById[String(v[6]).trim()] || loanByName[String(v[0]).trim()];
    const n = Math.round(toNum_(v[1]));
    if (!l || n < 1) return;
    const paid = v[3] === true || String(v[3]).toUpperCase() === 'TRUE';
    const date = toDate_(v[4], tz), note = String(v[5] || '').trim();
    // ค่างวดที่จ่าย: ว่าง หรือเท่ากับตามสัญญา = ใช้ตามสัญญา
    const sched = loanSched_(l, n);
    let inst = null;
    if (String(v[8]).trim() !== '' && Math.abs(toNum_(v[8]) - sched) >= 0.005) inst = toNum_(v[8]);
    // ค่าอะไรเพิ่มงวดนี้: ว่าง หรือเหมือนค่าเริ่มต้นของรายการ = ใช้ค่าเริ่มต้น · "-" = ไม่มี
    let items = null;
    const itemsRaw = String(v[9] == null ? '' : v[9]).trim();
    if (itemsRaw !== '') {
      const it = itemsRaw === '-' ? [] : parseExtras_(itemsRaw);
      if (formatExtras_(it) !== formatExtras_(l.extras)) items = it;
    }
    // จ่ายจริง: ว่าง หรือเท่ากับ ค่างวด + ค่าอะไรเพิ่ม = ไม่ได้แก้ยอดรวม
    let actual = null;
    if (String(v[7]).trim() !== '') {
      const a = toNum_(v[7]);
      const def = (inst === null ? sched : inst) + sumExtras_(items === null ? l.extras : items);
      if (Math.abs(a - def) >= 0.005) actual = a;
    }
    if (paid || date || note || actual !== null || inst !== null || items !== null) l.pays.push({ n: n, paid: paid, date: date, note: note, inst: inst, items: items, actual: actual });
  });
  return loans;
}

function readSav_(ss, tz) {
  // ---- เงินฝาก ----
  const savAccounts = readRows_(getSheet_(ss, SAV_ACC_SHEET, SAV_ACC_HEADERS), SAV_ACC_HEADERS.length, 4)
    .map(function (r) {
      return {
        id: r.id, name: String(r.v[0]).trim(), icon: String(r.v[1] || '').trim(), goal: toNum_(r.v[2]), note: String(r.v[3] || ''),
        kind: String(r.v[5] || '').trim(), monthly: toNum_(r.v[6])
      };
    })
    .filter(function (x) { return x.name; });
  const accByName = {};
  savAccounts.forEach(function (a) { if (!accByName[a.name]) accByName[a.name] = a.id; });
  const savTx = readRows_(getSheet_(ss, SAV_TX_SHEET, SAV_TX_HEADERS), SAV_TX_HEADERS.length, 5)
    .map(function (r) {
      const type = String(r.v[1]).trim();
      return {
        id: r.id, date: toDate_(r.v[0], tz), type: (type === 'ถอน' || type.toLowerCase() === 'out') ? 'out' : 'in',
        acc: String(r.v[6] || '').trim() || accByName[String(r.v[2]).trim()] || '',
        amount: Math.abs(toNum_(r.v[3])), note: String(r.v[4] || '')
      };
    })
    .filter(function (x) { return x.amount && x.date; });
  return { savAccounts: savAccounts, savTx: savTx };
}

function readLedger_(ss, tz) {
  // ---- รายรับรายจ่าย (ปรับยอด +/−) ----
  const typeByLabel = {};
  Object.keys(LEDGER_TYPES).forEach(function (k) { typeByLabel[LEDGER_TYPES[k]] = k; });
  return readRows_(getSheet_(ss, LEDGER_SHEET, LEDGER_HEADERS), LEDGER_HEADERS.length, 7)
    .map(function (r) {
      const date = toDate_(r.v[0], tz);
      const label = String(r.v[9] || '').trim();
      return {
        id: r.id, date: date, kind: String(r.v[1]).trim() === 'ค่าใช้จ่าย' ? 'exp' : 'inc', name: String(r.v[2] || '').trim(),
        note: String(r.v[3] || '').trim(), amount: toNum_(r.v[4]), month: toMonth_(r.v[6], tz) || date.slice(0, 7), ref: String(r.v[8] || '').trim(),
        type: typeByLabel[label] || (LEDGER_TYPES[label] ? label : ''), at: toNum_(r.v[10])
      };
    })
    // ยอดตั้งต้นเป็น 0 ได้ (ประเภท ตั้งยอดเงินคงเหลือ)
    .filter(function (x) { return (x.amount || x.type === 'open') && x.date && (x.ref || x.name); });
}

// เขียนเฉพาะหมวดที่ส่งมา (หมวดที่ไม่ได้ส่งมา = ไม่เปลี่ยน ไม่แตะแผ่นงาน)
function writeAll_(ss, data) {
  const written = [];
  if (Array.isArray(data.fixedExpenses)) {
    const fixed = data.fixedExpenses.map(function (f) {
      return [String(f.month || ''), String(f.name || ''), toNum_(f.amount), !!f.paid, String(f.id || Utilities.getUuid())];
    });
    fixed.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    writeTable_(getSheet_(ss, FIXED_SHEET, FIXED_HEADERS), FIXED_HEADERS.length, fixed, { textCols: [1, 2, 5], moneyCol: 3, checkCol: 4 });
    written.push('fixed');
  }
  if (Array.isArray(data.customIncomes)) {
    const incomes = data.customIncomes.map(function (i) {
      const used = (Array.isArray(i.used) ? i.used : []).map(String).filter(function (m) { return /^\d{4}-\d{2}$/.test(m); });
      return [String(i.name || ''), toNum_(i.amount), String(i.id || Utilities.getUuid()), used.join(', ')];
    });
    writeTable_(getSheet_(ss, INCOME_SHEET, INCOME_HEADERS), INCOME_HEADERS.length, incomes, { textCols: [1, 3, 4], moneyCol: 2 });
    written.push('incomes');
  }

  // แอปเวอร์ชันเก่าไม่ได้ส่งข้อมูลผ่อนชำระ/เงินฝากมา → ไม่แตะแผ่นงานเหล่านั้น (กันข้อมูลหาย)
  if (Array.isArray(data.loans)) {
    const loanRows = [], payRows = [];
    data.loans.forEach(function (l) {
      const id = String(l.id || Utilities.getUuid());
      const months = Math.min(600, Math.max(1, Math.round(toNum_(l.months)) || 1));
      const name = String(l.name || ''), start = String(l.start || ''), dueDay = Math.round(toNum_(l.dueDay)) || 1;
      const extras = parseExtras_(l.extras);
      const hasFirst = l.first !== null && l.first !== undefined && String(l.first) !== '';
      const lc = { amount: toNum_(l.amount), first: hasFirst ? toNum_(l.first) : null, extras: extras };
      const perPeriod = loanActual_(lc, 2);
      loanRows.push([name, String(l.icon || ''), months, toNum_(l.amount), start, dueDay, String(l.note || ''), id, formatExtras_(extras), perPeriod, hasFirst ? toNum_(l.first) : '']);
      const pays = {};
      (Array.isArray(l.pays) ? l.pays : []).forEach(function (p) { pays[Math.round(toNum_(p.n))] = p; });
      for (let n = 1; n <= months; n++) {
        const p = pays[n] || {};
        const hasP = !!pays[n];
        const hasInst = p.inst !== null && p.inst !== undefined && String(p.inst) !== '';
        const inst = hasInst ? toNum_(p.inst) : loanSched_(lc, n);
        const hasItems = Array.isArray(p.items);
        const items = hasItems ? parseExtras_(p.items) : extras;
        const hasActual = p.actual !== null && p.actual !== undefined && String(p.actual) !== '';
        // งวดที่มีข้อมูลแสดงยอดเต็มเสมอ (อ่านกลับ: ถ้าเท่ากับค่าเริ่มต้น จะถือว่าไม่ได้แก้)
        const actual = hasActual ? toNum_(p.actual) : (p.paid ? inst + sumExtras_(items) : '');
        const itemsText = !hasP ? '' : (items.length ? formatExtras_(items) : (extras.length ? '-' : ''));
        payRows.push([name, n, dueDate_(start, n, dueDay), !!p.paid, String(p.date || ''), String(p.note || ''), id, actual, hasP ? inst : '', itemsText]);
      }
    });
    writeTable_(getSheet_(ss, LOAN_SHEET, LOAN_HEADERS), LOAN_HEADERS.length, loanRows, { textCols: [1, 2, 5, 7, 8, 9], moneyCol: [4, 10, 11] });
    writeTable_(getSheet_(ss, LOAN_PAY_SHEET, LOAN_PAY_HEADERS), LOAN_PAY_HEADERS.length, payRows, { textCols: [1, 3, 5, 6, 7, 10], checkCol: 4, moneyCol: [8, 9] });
    written.push('loans');
  }
  if (Array.isArray(data.savAccounts) && Array.isArray(data.savTx)) {
    const accName = {};
    const accRows = data.savAccounts.map(function (a) {
      const id = String(a.id || Utilities.getUuid());
      accName[id] = String(a.name || '');
      return [String(a.name || ''), String(a.icon || ''), toNum_(a.goal), String(a.note || ''), id, String(a.kind || ''), toNum_(a.monthly)];
    });
    const txRows = data.savTx.map(function (t) {
      const acc = String(t.acc || '');
      return [String(t.date || ''), t.type === 'out' ? 'ถอน' : 'ฝาก', accName[acc] || '', Math.abs(toNum_(t.amount)), String(t.note || ''), String(t.id || Utilities.getUuid()), acc];
    });
    txRows.sort(function (a, b) { return a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0; }); // ใหม่สุดอยู่บน
    writeTable_(getSheet_(ss, SAV_ACC_SHEET, SAV_ACC_HEADERS), SAV_ACC_HEADERS.length, accRows, { textCols: [1, 2, 4, 5, 6], moneyCol: [3, 7] });
    writeTable_(getSheet_(ss, SAV_TX_SHEET, SAV_TX_HEADERS), SAV_TX_HEADERS.length, txRows, { textCols: [1, 2, 3, 5, 6, 7], moneyCol: 4 });
    written.push('sav');
  }

  // แอปเวอร์ชันเก่าไม่ได้ส่งรายการรับ-จ่ายมา → ไม่แตะแผ่นงานนี้
  if (Array.isArray(data.ledger)) {
    const ledRows = data.ledger.map(function (t) {
      const amt = toNum_(t.amount), exp = t.kind === 'exp';
      const date = String(t.date || '');
      const type = LEDGER_TYPES[t.type] ? t.type : 'adj';
      return [date, exp ? 'ค่าใช้จ่าย' : 'รายรับ', String(t.name || ''), String(t.note || ''), amt, type === 'open' ? 0 : (exp ? -amt : amt),
        String(t.month || date.slice(0, 7)), String(t.id || Utilities.getUuid()), String(t.ref || ''), LEDGER_TYPES[type], toNum_(t.at) || ''];
    });
    ledRows.sort(function (a, b) { return a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0; }); // ใหม่สุดอยู่บน
    writeTable_(getSheet_(ss, LEDGER_SHEET, LEDGER_HEADERS), LEDGER_HEADERS.length, ledRows, { textCols: [1, 2, 3, 4, 7, 8, 9, 10], moneyCol: [5, 6] });
    written.push('ledger');
  }

  const at = toNum_(data.updatedAt) || Date.now();
  setUpdatedAt_(ss, at, written);
  return at;
}

function getSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  // สร้างหัวตาราง (หรือเติมหัวคอลัมน์ใหม่ให้ชีตที่สร้างด้วยโค้ดเวอร์ชันเก่า)
  if (headers && (sh.getLastRow() === 0 || sh.getRange(1, headers.length).getValue() === '' || sh.getRange(1, headers.length).getValue() !== headers[headers.length - 1])) {
    sh.getRange(1, 1, 1, headers.length)
      .setValues([headers])
      .setFontWeight('bold')
      .setBackground('#0B1020')
      .setFontColor('#E8C46A');
    sh.setFrozenRows(1);
  }
  return sh;
}

// อ่านแถวข้อมูล — แถวที่เพิ่มเองในชีตและยังไม่มี id จะถูกสร้าง id ให้อัตโนมัติ
function readRows_(sh, width, idCol) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const values = sh.getRange(2, 1, last - 1, width).getValues();
  const out = [];
  let changed = false;
  values.forEach(function (v) {
    if (v.every(function (c) { return c === '' || c === false; })) return;
    if (!v[idCol]) { v[idCol] = Utilities.getUuid(); changed = true; }
    out.push({ v: v, id: String(v[idCol]) });
  });
  if (changed) {
    sh.getRange(2, idCol + 1, values.length, 1).setNumberFormat('@')
      .setValues(values.map(function (v) { return [v[idCol]]; }));
  }
  return out;
}

// อ่านแถวข้อมูลแบบไม่สร้าง id (ใช้กับแผ่นงานที่อ้างอิง id ของแผ่นงานอื่น)
function readValues_(sh, width) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, width).getValues().filter(function (v) {
    return !v.every(function (c) { return c === '' || c === false; });
  });
}

function writeTable_(sh, width, rows, opt) {
  const last = sh.getLastRow();
  // ข้อมูลลดลงมาก (เช่น เครื่องที่ข้อมูลไม่ครบส่งมาทับ) → สำรองแผ่นงานเดิมไว้ก่อน
  if (last - 1 >= 5 && rows.length < (last - 1) * 0.6) backupSheet_(sh);
  if (last > 1) {
    const old = sh.getRange(2, 1, last - 1, width);
    old.clearContent();
    old.clearDataValidations();
  }
  if (!rows.length) return;
  const n = rows.length;
  (opt.textCols || []).forEach(function (c) { sh.getRange(2, c, n, 1).setNumberFormat('@'); });
  [].concat(opt.moneyCol || []).forEach(function (c) { sh.getRange(2, c, n, 1).setNumberFormat('#,##0.00'); });
  if (opt.checkCol) sh.getRange(2, opt.checkCol, n, 1).insertCheckboxes(); // ต้องใส่ก่อน setValues
  sh.getRange(2, 1, n, width).setValues(rows);
  sh.autoResizeColumns(1, width);
}

function backupSheet_(sh) {
  try {
    const ss = sh.getParent();
    const name = BACKUP_PREFIX + sh.getName() + ' ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm:ss');
    const copy = sh.copyTo(ss).setName(name.slice(0, 99));
    copy.hideSheet();
    const olds = ss.getSheets().filter(function (x) { return x.getName().indexOf(BACKUP_PREFIX) === 0; })
      .sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
    olds.slice(BACKUP_KEEP).forEach(function (x) { ss.deleteSheet(x); });
  } catch (err) { /* สำรองไม่สำเร็จไม่ให้กระทบการบันทึก */ }
}

function getUpdatedAt_(ss) {
  const sh = ss.getSheetByName(META_SHEET);
  return sh ? toNum_(sh.getRange('B1').getValue()) : 0;
}

// เวลาแก้ไขล่าสุดแยกตามหมวด { fixed: ms, loans: ms, ... } (เก็บเป็น JSON ใน _meta!B2)
function getStamps_(ss) {
  const sh = ss.getSheetByName(META_SHEET);
  let st = {};
  if (sh) { try { st = JSON.parse(String(sh.getRange('B2').getValue() || '{}')) || {}; } catch (err) { st = {}; } }
  const out = {};
  SECTION_NAMES.forEach(function (k) { out[k] = toNum_(st[k]); });
  return out;
}

// secs = หมวดที่เพิ่งแก้ไข → ประทับเวลาให้หมวดนั้น (แอปจะโหลดเฉพาะหมวดที่เวลาเปลี่ยน)
function setUpdatedAt_(ss, at, secs) {
  let sh = ss.getSheetByName(META_SHEET);
  if (!sh) {
    sh = ss.insertSheet(META_SHEET);
    sh.getRange('A1').setValue('updatedAt');
    sh.getRange('A2').setValue('stamps');
    sh.hideSheet();
  }
  sh.getRange('B1').setValue(at);
  if (secs && secs.length) {
    const st = getStamps_(ss);
    // ประทับเวลาไม่ซ้ำกับค่าเดิม แม้บันทึกซ้ำภายในมิลลิวินาทีเดียวกัน
    secs.forEach(function (k) { st[k] = Math.max(at, st[k] + 1); });
    sh.getRange('B2').setNumberFormat('@').setValue(JSON.stringify(st));
  }
}

function toMonth_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM');
  const m = String(v).trim().match(/^(\d{4})-(\d{1,2})/);
  return m ? m[1] + '-' + ('0' + m[2]).slice(-2) : '';
}

function toDate_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  const m = String(v || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : '';
}

// วันครบกำหนดของงวดที่ n (ถ้าเดือนนั้นมีวันไม่ถึง จะใช้วันสุดท้ายของเดือน)
function dueDate_(start, n, dueDay) {
  const m = String(start).match(/^(\d{4})-(\d{2})/);
  if (!m) return '';
  const t = Number(m[1]) * 12 + Number(m[2]) - 1 + (n - 1);
  const y = Math.floor(t / 12), mo = t % 12 + 1;
  const d = Math.min(dueDay, new Date(y, mo, 0).getDate());
  return y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2);
}

// "2026-10, 2026-11" → ['2026-10', '2026-11']
function toMonthList_(v, tz) {
  if (v instanceof Date) return [Utilities.formatDate(v, tz, 'yyyy-MM')];
  return String(v || '').split(/[,\s]+/)
    .map(function (s) { return toMonth_(s, tz); })
    .filter(function (s, i, a) { return s && a.indexOf(s) === i; });
}

// "ดอกเบี้ย=150; ประกัน=50" หรือ [{ name, amount }] → [{ name, amount }]
function parseExtras_(v) {
  let arr = [];
  if (Array.isArray(v)) arr = v;
  else String(v || '').split(/[;\n]+/).forEach(function (x) {
    const i = x.lastIndexOf('=');
    if (i >= 0) arr.push({ name: x.slice(0, i), amount: x.slice(i + 1) });
  });
  return arr.map(function (e) {
    return { name: String(e.name || '').replace(/[=;\n\r]/g, ' ').replace(/\s+/g, ' ').trim() || 'ค่าใช้จ่ายเพิ่ม', amount: toNum_(e.amount) };
  }).filter(function (e) { return e.amount; });
}

function formatExtras_(extras) {
  return extras.map(function (e) { return e.name + '=' + e.amount; }).join('; ');
}

// ค่างวดตามสัญญาของงวดที่ n (งวดแรกอาจต่างจากงวดอื่น)
function loanSched_(l, n) {
  return (n === 1 && l.first !== null && l.first !== undefined) ? toNum_(l.first) : toNum_(l.amount);
}
function sumExtras_(extras) {
  return (extras || []).reduce(function (s, e) { return s + toNum_(e.amount); }, 0);
}
// จ่ายจริงของงวดที่ n (ค่าเริ่มต้น) = ค่างวดตามสัญญา + ค่าใช้จ่ายเพิ่มของรายการ
function loanActual_(l, n) {
  return loanSched_(l, n) + sumExtras_(l.extras);
}

function toNum_(v) {
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[,฿\s]/g, ''));
  return isNaN(n) ? 0 : n;
}
