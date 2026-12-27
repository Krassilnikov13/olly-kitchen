/*
 * Olly plus — серверная часть (Google Apps Script), привязана к Google-таблице.
 * Листы: «Пользователи», «Карты», «Состав», «Журнал», «Просмотры», «Ознакомления» — создаются сами.
 * Фото лежат на Google Диске в папке «Техкарты — фото» (создаётся сама).
 *
 * Правила (кто что может, как сохраняется карта) — в Core (core.js, вклеен выше в Code.gs).
 * Здесь только: вход по PIN, чтение/запись листов, фото на Диске, защита от массового просмотра.
 *
 * ПЕРВЫЙ ЗАПУСК: выбери функцию setup и нажми «Выполнить».
 */

var MAX_PIN_FAILS = 5;          // столько неверных PIN подряд...
var PIN_LOCK_SECONDS = 600;     // ...и вход для этого имени закрыт на 10 минут
var MAX_VIEWS_PER_HOUR = 120;   // повар не может открыть больше карт за час
var PHOTO_FOLDER_NAME = 'Техкарты — фото';

function setup() {
  var db = sheetDb_();
  Object.keys(Core.TABLES).forEach(function (t) { getSheet_(t); });
  var added = Core.seedMenu(db);
  var usr = getSheet_('users');
  if (usr.getLastRow() < 2) {
    usr.getRange(2, 1, 1, 4).setValues([['Вадим', '', 'админ', 'да']]);
  }
  photoFolder_();
  Logger.log('Готово. Добавлено блюд из меню: ' + added +
    '. Впиши PIN в лист «Пользователи» (колонка pin) и добавь остальных людей.');
}

// ---------- HTTP ----------

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action) return handleApi_(p.action, p, p.token);
  return ContentService.createTextOutput('Olly plus: сервер работает');
}

function doPost(e) {
  var body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) {}
  return handleApi_(body.action, body.payload || {}, body.token);
}

function handleApi_(action, payload, token) {
  var result;
  try {
    var db = sheetDb_();
    if (action === 'listUsers') result = { users: Core.listUserNames(db), roles: Core.listUserRoles(db) };
    else if (action === 'login') result = login_(db, payload.name, payload.pin);
    else {
      var user = userFromToken_(db, token);
      if (!user) result = { error: 'auth' };
      else if (/^lab(List|Read|Save|Photo|Publish)$/.test(action)) result = ollyLabApi_(db,user,action,payload);
      else if (action === 'ackRecipe') result = withLock_(function(){return Core.acknowledge(db,user,payload);});
      else if (action === 'menuInfo') result = {time:menuInfo_(payload.kind).time || ''};
      else if (action === 'readMenu') result = readMenu_(payload.kind);
      else if (action === 'saveMenu') result = withLock_(function(){return saveMenu_(user,payload);});
      else if (action === 'getService') result = Core.service(db,user);
      else if (action === 'getIndex') {
        // разово: вписать «Состав для гостя» во все блюда, где он пустой (при первом входе шефа)
        var gf = 0, pr = PropertiesService.getScriptProperties();
        if (user && user.role === 'admin' && !pr.getProperty('guestFill_v1')) {
          var fr = withLock_(function () { return Core.fillGuest(db, user, {}); });
          gf = fr && fr.items ? fr.items.length : 0;
          pr.setProperty('guestFill_v1', new Date().toISOString());
        }
        result = Core.index(db, user);
        if (gf && result) result.guestFilled = gf;
      }
      else if (action === 'getCard') result = viewLimit_(user) || Core.card(db, user, String(payload.id || ''));
      else if (action === 'saveCard') result = withLock_(function () { return Core.save(db, user, payload); });
      else if (action === 'deleteCard') result = withLock_(function () { return Core.setDeleted(db, user, String(payload.id), true); });
      else if (action === 'restoreCard') result = withLock_(function () { return Core.setDeleted(db, user, String(payload.id), false); });
      else if (action === 'uploadPhoto') result = uploadPhoto_(db, user, payload);
      else if (action === 'removePhoto') result = withLock_(function () { return replacePhoto_(db, user, String(payload.cardId), ''); });
      else if (action === 'getLog') result = Core.getLog(db, user);
      else if (action === 'getViews') result = Core.getViews(db, user);
      else if (action === 'listStaff') result = Core.listStaff(db, user);
      else if (action === 'importCards') result = payload.dryRun ? Core.importCards(db, user, payload) : withLock_(function () { return Core.importCards(db, user, payload); });
      else if (action === 'saveAct') result = saveActWithPhoto_(db, user, payload);
      else if (action === 'deleteAct') { result = withLock_(function () { return Core.deleteAct(db, user, payload); }); if (result && result.oldPhotoId) trash_(String(result.oldPhotoId).split(',')); }
      else if (action === 'applyAct') result = withLock_(function () { return Core.applyAct(db, user, payload); });
      else if (action === 'iikoReport') result = Core.iikoReport(db, user);
      else if (action === 'getShift') result = Core.getShift(db, user, payload);
      else if (action === 'getTeam') result = Core.getTeam(db, user, payload);
      else if (action === 'getTasks') result = user && user.role === 'admin' ? { tasks: Core.tasksAll(db) } : { error: 'forbidden', message: 'Нет доступа' };
      else if (action === 'checkTask' || action === 'uncheckTask' || action === 'saveTasks' || action === 'fillGuest' || action === 'addPrep' || action === 'setPrep' || action === 'shiftOps' || action === 'teamOps') result = withLock_(function () { return Core[action](db, user, payload); });
      else if (action === 'iikoMark') result = withLock_(function () { return Core.iikoMark(db, user, payload); });
      else if (action === 'saveStaff') result = withLock_(function () { return Core.saveStaff(db, user, payload); });
      else result = { error: 'unknown', message: 'Неизвестное действие: ' + action };
    }
  } catch (err) {
    result = { error: 'server', message: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- ЛИСТЫ ----------

function getSheet_(t) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var name = Core.SHEET_NAMES[t], headers = Core.TABLES[t];
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    // всё храним как текст, чтобы «1/2» не превращалось в дату, а 0,5 не теряло запятую
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
  } else if (sh.getLastColumn() < headers.length) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  return sh;
}

function sheetDb_() {
  function cell(v) {
    if (Object.prototype.toString.call(v) === '[object Date]') return v.toISOString();
    return v === undefined || v === null ? '' : v;
  }
  function out(v) {
    if (v === undefined || v === null) return '';
    if (typeof v === 'string' && /^[=+]/.test(v)) return "'" + v; // не даём тексту стать формулой
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return "'" + v; // и дате — датой (смена: колонка date)
    return v;
  }
  return {
    get: function (t) {
      var keys = Core.TABLES[t];
      var sh = getSheet_(t);
      var last = sh.getLastRow();
      if (last < 2) return [];
      var vals = sh.getRange(2, 1, last - 1, keys.length).getValues();
      var res = [];
      for (var i = 0; i < vals.length; i++) {
        if (vals[i][0] === '' || vals[i][0] === null) continue;
        var o = {};
        for (var j = 0; j < keys.length; j++) o[keys[j]] = cell(vals[i][j]);
        res.push(o);
      }
      return res;
    },
    set: function (t, arr) {
      var keys = Core.TABLES[t];
      var sh = getSheet_(t);
      var last = sh.getLastRow();
      if (last > 1) sh.getRange(2, 1, last - 1, keys.length).clearContent();
      if (!arr.length) return;
      var data = arr.map(function (o) { return keys.map(function (k) { return out(o[k]); }); });
      var need = data.length + 1 - sh.getMaxRows();
      if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need);
      sh.getRange(2, 1, data.length, keys.length).setNumberFormat('@').setValues(data);
    },
    add: function (t, o) {
      var keys = Core.TABLES[t];
      getSheet_(t).appendRow(keys.map(function (k) { return out(o[k]); }));
    }
  };
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var r = fn();
    SpreadsheetApp.flush();
    return r;
  } finally {
    lock.releaseLock();
  }
}

// ---------- ВХОД ----------
// Токен = имя + подпись(имя, PIN). Сменил PIN или поставил active = «нет» — вход на телефоне перестаёт работать.

function secret_() {
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty('AUTH_SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('AUTH_SECRET', s); }
  return s;
}
function b64_(s) { return Utilities.base64EncodeWebSafe(Utilities.newBlob(s).getBytes()).replace(/=+$/, ''); }
function sign_(name, pin) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(name + '\n' + pin, secret_())).replace(/=+$/, '');
}

function userFromToken_(db, token) {
  if (!token) return null;
  var parts = String(token).split('.');
  if (parts.length !== 2) return null;
  var name;
  try {
    var b = parts[0] + '==='.slice((parts[0].length + 3) % 4);
    name = Utilities.newBlob(Utilities.base64DecodeWebSafe(b)).getDataAsString();
  } catch (err) { return null; }
  var user = Core.findUser(db, name);
  if (!user || !user.pin) return null;
  if (sign_(user.name, user.pin) !== parts[1]) return null;
  return user;
}

function login_(db, name, pin) {
  name = String(name || '').trim();
  pin = String(pin || '').trim();
  var cache = CacheService.getScriptCache();
  var failKey = 'fails_' + b64_(name);
  var fails = parseInt(cache.get(failKey) || '0', 10);
  if (fails >= MAX_PIN_FAILS) return { error: 'locked', message: 'Слишком много неверных попыток. Подожди 10 минут.' };
  var user = Core.findUser(db, name);
  if (!user || !user.pin || user.pin !== pin) {
    cache.put(failKey, String(fails + 1), PIN_LOCK_SECONDS);
    return { error: 'bad_pin', message: 'Неверный PIN' };
  }
  cache.remove(failKey);
  return { token: b64_(user.name) + '.' + sign_(user.name, user.pin), user: { name: user.name, role: user.role } };
}

// Повар не может пролистать всю базу за вечер: не больше MAX_VIEWS_PER_HOUR карт в час
function viewLimit_(user) {
  if (Core.canEdit(user)) return null;
  var cache = CacheService.getScriptCache();
  var key = 'views_' + b64_(user.name) + '_' + Math.floor(Date.now() / 3600000);
  var n = parseInt(cache.get(key) || '0', 10) + 1;
  cache.put(key, String(n), 3700);
  if (n > MAX_VIEWS_PER_HOUR) return { error: 'limit', message: 'Слишком много открытых карт за час. Обратись к шефу.' };
  return null;
}

// ---------- ФОТО НА ДИСКЕ ----------

function photoFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('PHOTO_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder(PHOTO_FOLDER_NAME);
  props.setProperty('PHOTO_FOLDER', f.getId());
  return f;
}

function uploadPhoto_(db, user, p) {
  if (!Core.canEdit(user)) return { error: 'forbidden', message: 'Нет прав' };
  var cardId = String(p.cardId || '');
  var data = String(p.data || '').replace(/^data:[^,]+,/, '');
  if (!cardId || !data) return { error: 'bad', message: 'Нет фото' };
  if (data.length > 4 * 1024 * 1024) return { error: 'bad', message: 'Фото слишком большое' };
  var blob = Utilities.newBlob(Utilities.base64Decode(data), 'image/jpeg', cardId + '_' + Date.now() + '.jpg');
  var file = photoFolder_().createFile(blob);
  // по ссылке видно только саму картинку; ссылку знает только приложение
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var res = withLock_(function () { return replacePhoto_(db, user, cardId, file.getId()); });
  if (res.error) { try { file.setTrashed(true); } catch (e) {} }
  else res.photoId = file.getId();
  return res;
}

// Акт разбора с фото весов: фото кладём в ту же папку на Диске, ссылку — в строку акта.
function saveActWithPhoto_(db, user, p) {
  p = p || {};
  var list = (Array.isArray(p.photos) ? p.photos : (p.photo ? [p.photo] : [])).slice(0, 6), files = [];
  delete p.photo; delete p.photos; p.photoId = '';
  if (list.length && (!user || user.role === 'waiter')) return { error: 'forbidden', message: 'Нет доступа' };
  for (var i = 0; i < list.length; i++) {
    var data = String(list[i] || '').replace(/^data:[^,]+,/, '');
    if (!data) continue;
    if (data.length > 4 * 1024 * 1024) { trash_(files); return { error: 'bad', message: 'Фото слишком большое' }; }
    var file = photoFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(data), 'image/jpeg', 'act_' + String(p.cardId || '') + '_' + Date.now() + '_' + i + '.jpg'));
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    files.push(file.getId());
  }
  p.photoId = files.join(',');
  var res = withLock_(function () { return Core.saveAct(db, user, p); });
  if (res && res.error) trash_(files);
  return res;
}
function trash_(ids) {
  (ids || []).forEach(function (id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {} });
}

function replacePhoto_(db, user, cardId, newId) {
  var res = Core.setPhoto(db, user, cardId, newId);
  if (res.ok && res.oldPhotoId) {
    try { DriveApp.getFileById(res.oldPhotoId).setTrashed(true); } catch (e) {}
  }
  return res;
}

// Основное меню. Записываем ссылку только после создания новой копии.
// kind: 'main' — основное меню, 'special' — спешл-меню (праздничные, сезонные)
function menuKey_(kind){ return kind==='special' ? 'SPECIAL_PDF' : 'MAIN_PDF'; }
function menuInfo_(kind){
  return JSON.parse(PropertiesService.getScriptProperties().getProperty(menuKey_(kind))||'{}');
}
function readMenu_(kind){
  var info=menuInfo_(kind);
  if(!info.fileId) return {};
  return {time:info.time,data:Utilities.base64Encode(DriveApp.getFileById(info.fileId).getBlob().getBytes())};
}
function saveMenu_(user,p){
  if(!Core.canEdit(user))return {error:'forbidden',message:'Нет прав'};
  if(!p.data || typeof p.data!=='string' || p.data.length>13981016 || p.data.slice(0,6)!=='JVBERi')
    return {error:'pdf',message:'Выбери PDF до 10 МБ'};
  var bytes=Utilities.base64Decode(p.data);
  if(bytes.length>10485760 || bytes[4]!==45) return {error:'pdf',message:'Неверный PDF'};
  var props=PropertiesService.getScriptProperties();
  var folderId=props.getProperty('MENU_FOLDER');
  var folder=folderId?DriveApp.getFolderById(folderId):DriveApp.createFolder('Olly plus — архив меню');
  if(!folderId)props.setProperty('MENU_FOLDER',folder.getId());
  var time=new Date().toISOString();
  var file=folder.createFile(Utilities.newBlob(bytes,'application/pdf',(p.kind==='special'?'Olly спешл ':'Olly ')+time+'.pdf'));
  props.setProperty(menuKey_(p.kind), JSON.stringify({time:time,fileId:file.getId(),by:user.name}));
  return {time:time};
}
