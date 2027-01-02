// СОБРАНО АВТОМАТИЧЕСКИ из core.js и apps-script/server.gs (tools/build-gs.sh). Правь исходники, не этот файл.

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

/*
 * Olly plus — общая логика.
 * Один и тот же код работает в двух местах:
 *   1) в Google Apps Script (сборка apps-script/Code.gs = core.js + apps-script/server.gs);
 *   2) в браузере в демо-режиме (index.html подключает core.js и хранит данные на телефоне).
 * Здесь нет ничего про Google: только правила — кто что видит, как сохраняется карта,
 * как пишется журнал. Хранилище передаётся снаружи как db = { get(t), set(t, rows), add(t, row) }.
 */
var Core = (function () {

  var TABLES = {
    users: ['name', 'pin', 'role', 'active', 'post', 'team'],
    sched: ['id', 'date', 'user', 'shift'],
    marks: ['id', 'date', 'user', 'mark', 'by', 'at'],
    fines: ['id', 'date', 'user', 'amount', 'reason', 'by', 'at'],
    swaps: ['id', 'date', 'user', 'team', 'by', 'at'],
    subs: ['id', 'date', 'user', 'with', 'by', 'at'],     // user вышел вместо with   // человек в этот день работал на другом цехе
    cards: ['id', 'type', 'name', 'section', 'menuSection', 'halls', 'yield', 'yieldUnit', 'tech',
            'photoId', 'iikoCode', 'deleted', 'createdAt', 'updatedAt', 'updatedBy', 'revision', 'changedAt','special','hideService','guestIngredients','pitch','allergens','serveTime','prep','ready'],
    rows: ['id', 'cardId', 'pos', 'refCardId', 'name', 'unit', 'gross', 'net', 'note'],
    log: ['time', 'user', 'cardId', 'cardName', 'action', 'details'],
    acks: ['time','user','cardId','cardName','revision','changedAt'],
    acts: ['id','time','user','cardId','cardName','product','unit','gross','net','waste','note','photoId'],
    views: ['time', 'user', 'cardId', 'cardName'],
    iiko: ['time', 'user', 'cardId', 'cardName', 'coef', 'yieldPct'],
    tasks: ['id', 'pos', 'title', 'time', 'kind', 'active'],
    checks: ['id', 'date', 'taskId', 'title', 'user', 'time', 'note', 'ok'],
    prep: ['id', 'date', 'user', 'cardId', 'name', 'qty', 'unit', 'done', 'doneAt', 'doneBy']
  };
  var SHEET_NAMES = { users: 'Пользователи', cards: 'Карты', rows: 'Состав', log: 'Журнал', views: 'Просмотры', acks: 'Ознакомления', acts: 'Акты разбора', iiko: 'Внесено в iiko', tasks: 'Чек-лист пункты', checks: 'Чек-лист отметки', prep: 'План заготовок', sched: 'График', marks: 'Табель', fines: 'Штрафы', swaps: 'Подмены цеха', subs: 'Замены' };

  var SECTIONS = ['Горячий цех', 'Холодный цех'];
  var HALLS = ['Olly', 'London Prime'];
  var UNITS = ['г', 'кг', 'мл', 'л', 'шт', 'порц'];

  // Меню кухни (Olly + London Prime) — стартовый список блюд, пока без состава.
  // [раздел меню, блюдо, цех: Г/Х, залы: O / L / OL]
  var MENU = [
    ['Завтраки', 'Гранола с йогуртом и свежими ягодами', 'Х', 'O'],
    ['Завтраки', 'Рисовая каша с манго', 'Г', 'O'],
    ['Завтраки', 'Овсяная каша с малиновым кули', 'Г', 'O'],
    ['Завтраки', 'Картофельные драники со сметаной и красной икрой', 'Г', 'O'],
    ['Завтраки', 'Тост с кремчизом и лососем', 'Х', 'O'],
    ['Завтраки', 'Шакшука', 'Г', 'O'],
    ['Завтраки', 'Сырники иримшик с клубникой', 'Г', 'OL'],
    ['Завтраки', 'Панкейки с кремчизом и свежей клубникой', 'Г', 'O'],
    ['Завтраки', 'Фирменный завтрак с лососем', 'Г', 'O'],
    ['Завтраки', 'Английский завтрак', 'Г', 'O'],
    ['Завтраки', 'Зелёный греческий завтрак с мягким яйцом и хумусом', 'Г', 'O'],
    ['Завтраки', 'Фрэнч дог с говяжьей сосиской', 'Г', 'O'],
    ['Завтраки', 'Французский омлет с камамбером и трюфелем', 'Г', 'O'],
    ['Завтраки', 'Оладушки со сметаной и красной икрой', 'Г', 'O'],
    ['Дополнительно к завтраку', 'Красная икра, 30 гр.', 'Х', 'O'],
    ['Дополнительно к завтраку', 'Слабосолёный лосось, 40 гр.', 'Х', 'O'],
    ['Дополнительно к завтраку', 'Авокадо половинка, 60 гр.', 'Х', 'O'],
    ['Дополнительно к завтраку', 'Говяжьи сосиски, 1 шт.', 'Г', 'O'],
    ['Дополнительно к завтраку', 'Колбаска гриль куриная / говяжья, 1 шт.', 'Г', 'O'],
    ['Дополнительно к завтраку', 'Яйца на выбор, 3 шт.', 'Г', 'O'],
    ['Дополнительно к завтраку', 'Сливочное масло, 50 гр.', 'Х', 'O'],
    ['Дополнительно к завтраку', 'Ташкентские томаты, 100 гр.', 'Х', 'O'],
    ['Дополнительно к завтраку', 'Свежие огурцы, 100 гр.', 'Х', 'O'],
    ['Дополнительно к завтраку', 'Круассан, 1 шт.', 'Г', 'O'],
    ['Дополнительно к завтраку', 'Лепёшка роти, 1 шт.', 'Г', 'O'],
    ['Дополнительно к завтраку', 'Тартин со льном, 100 гр.', 'Х', 'O'],
    ['Дополнительно к завтраку', 'Солодовый хлеб, 100 гр.', 'Х', 'O'],
    ['Основные блюда', 'Бедро цыплёнка с печёным картофелем и домашним йогуртом', 'Г', 'OL'],
    ['Основные блюда', 'Половина цыплёнка с соусом бермонте и шпинатом', 'Г', 'OL'],
    ['Основные блюда', 'Утиная ножка конфи, печёный картофель, шпинат, вишнёвый соус', 'Г', 'OL'],
    ['Основные блюда', 'Колбаски гриль с пюре, квашеной капустой и луковым джемом', 'Г', 'OL'],
    ['Основные блюда', 'Бургер с говяжьей котлетой', 'Г', 'OL'],
    ['Основные блюда', 'Жареный картофель с говяжьей вырезкой и томатным соусом', 'Г', 'OL'],
    ['Основные блюда', 'Говяжье ребро с ризотто и муссом из пармезана', 'Г', 'OL'],
    ['Основные блюда', 'Бефстроганов по-деревенски', 'Г', 'OL'],
    ['Основные блюда', 'Щёки телячьи с картофельным пюре и куриным жу', 'Г', 'OL'],
    ['Основные блюда', 'Шатобриан с перечным соусом и картошкой пай', 'Г', 'OL'],
    ['Основные блюда', 'Филе миньон с картофельным пюре и шпинатом', 'Г', 'OL'],
    ['Основные блюда', 'Рибай на кости с соусом сальса Верде, зелёной аджикой и куриным жу', 'Г', 'OL'],
    ['Основные блюда', 'Сибас в соусе аква пацца', 'Г', 'OL'],
    ['Основные блюда', 'Филе лосося с зелёными овощами, шпинатом и соусом берблан', 'Г', 'OL'],
    ['Основные блюда', 'Римская пицца пепперони', 'Г', 'O'],
    ['Паста', 'Спагетти Aglio e Olio', 'Г', 'O'],
    ['Паста', 'Фетучини с куриным филе и грибами', 'Г', 'O'],
    ['Паста', 'Спагетти в томатном соусе с бураттой', 'Г', 'O'],
    ['Паста', 'Казарече с телячьими щёчками и муссом из пармезана', 'Г', 'O'],
    ['Паста', 'Спагетти с вонголе', 'Г', 'O'],
    ['Детям', 'Паста в сливочном соусе', 'Г', 'O'],
    ['Детям', 'Чизбургер', 'Г', 'O'],
    ['Салаты и закуски', 'Зелёный салат', 'Х', 'OL'],
    ['Салаты и закуски', 'Тарелка свежих овощей', 'Х', 'OL'],
    ['Салаты и закуски', 'Нисуаз с копчёным тунцом', 'Х', 'OL'],
    ['Салаты и закуски', 'Испанский с цыплёнком, томатным соусом и фисташками', 'Х', 'OL'],
    ['Салаты и закуски', 'Греческий с фетой', 'Х', 'OL'],
    ['Салаты и закуски', 'Хумус с ташкентскими томатами и лепёшкой роти', 'Х', 'OL'],
    ['Салаты и закуски', 'Жая тоннато', 'Х', 'OL'],
    ['Салаты и закуски', 'Баклажан запечённый с муссом из пармезана', 'Г', 'OL'],
    ['Салаты и закуски', 'Буррата с ташкентскими томатами и рукколой', 'Х', 'OL'],
    ['Салаты и закуски', 'Брускетта с креветками, ромеско и авокадо', 'Х', 'OL'],
    ['Салаты и закуски', 'Куриные нагетсы с соусом цезарь и трюфельным муссом', 'Г', 'OL'],
    ['Салаты и закуски', 'Сельдь с картофелем и квашеной капустой', 'Х', 'OL'],
    ['Салаты и закуски', 'Сырное плато', 'Х', 'OL'],
    ['Закуски к пиву', 'Креветки к пиву', 'Г', 'OL'],
    ['Закуски к пиву', 'Куриные крылья BBQ с соусом ранч и сельдереем', 'Г', 'OL'],
    ['Закуски к пиву', 'Фисташки', 'Х', 'OL'],
    ['Закуски к пиву', 'Чечил', 'Х', 'OL'],
    ['Закуски к пиву', 'Жареный чечил', 'Г', 'OL'],
    ['Закуски к пиву', 'Колбаски хворост', 'Г', 'OL'],
    ['Закуски к пиву', 'Бородинские гарлики с чесноком и пармезаном', 'Г', 'OL'],
    ['Суп', 'Куриный бульон с домашней лапшой', 'Г', 'O'],
    ['Суп', 'Шин Рамён Olly', 'Г', 'O'],
    ['Суп', 'Том ям с морепродуктами', 'Г', 'O'],
    ['Сеты на компанию', 'Мясной сет', 'Г', 'OL'],
    ['Сеты на компанию', 'Рыбный сет', 'Г', 'OL'],
    ['Сеты на компанию', 'Баварская классика', 'Г', 'L'],
    ['Сеты на компанию', 'Брецель и колбаски', 'Г', 'L'],
    ['Сеты на компанию', 'Колбаски фри', 'Г', 'L'],
    ['Гарниры', 'Хрустящий картофель', 'Г', 'OL'],
    ['Гарниры', 'Картофель фри с пармезаном', 'Г', 'OL'],
    ['Гарниры', 'Батат фри с мятым авокадо', 'Г', 'OL'],
    ['Гарниры', 'Овощи на гриле', 'Г', 'OL'],
    ['Гарниры', 'Кабачки с брокколи, эдомаме и шпинатом', 'Г', 'OL'],
    ['Гарниры', 'Кукуруза на гриле', 'Г', 'OL'],
    ['Десерты', 'Тирамису', 'Х', 'OL'],
    ['Десерты', 'Штрудель', 'Г', 'OL'],
    ['Десерты', 'Шоколадный фондан с жидким центром', 'Г', 'OL'],
    ['Десерты', 'Баскский чизкейк', 'Х', 'OL'],
    ['Десерты', 'Мороженое в ассортименте', 'Х', 'OL'],
    ['Десерты', 'Свежая клубника с ванильным мороженым', 'Х', 'OL']
  ];
  var MENU_ORDER = [];
  MENU.forEach(function (m) { if (MENU_ORDER.indexOf(m[0]) < 0) MENU_ORDER.push(m[0]); });

  // ---------- мелочи ----------
  function str(v) { return v == null ? '' : String(v).trim(); }
  function num(v) {
    if (v === '' || v == null) return '';
    var n = parseFloat(String(v).replace(',', '.').replace(/\s/g, ''));
    return isFinite(n) ? Math.round(n * 1000) / 1000 : '';
  }
  function nowIso() { return new Date().toISOString(); }
  // id, присланный телефоном (чтобы отметка сразу была «настоящей»), иначе — новый
  function cliId_(v, p) { v = str(v); return /^[a-z][a-z0-9]{6,30}$/.test(v) && v.charAt(0) === p ? v : newId(p); }
  function newId(p) { return (p || 'c') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function low(s) { return str(s).toLowerCase().replace(/ё/g, 'е'); }
  function fail(code, message) { return { error: code, message: message }; }

  function role(v) {
    v = low(v).replace(/[\s_-]/g, '');
    if (v === 'admin' || v === 'админ') return 'admin';
    if (v === 'sous' || v === 'сушеф') return 'sous';
    if (v === 'waiter' || v === 'официант') return 'waiter';
    if (v === 'accountant' || v === 'бухгалтер') return 'accountant';
    return 'cook';
  }
  function canEdit(u) { return !!u && (u.role === 'admin' || u.role === 'sous'); }
  function isActive(v) { v = low(v); return v === '' || v === 'да' || v === 'true' || v === '1' || v === 'yes'; }

  function users(db) {
    return db.get('users').filter(function (u) { return str(u.name); }).map(function (u) {
      return { name: str(u.name), pin: str(u.pin), role: role(u.role), active: isActive(u.active), post: str(u.post), team: str(u.team) };
    });
  }
  function findUser(db, name) {
    name = str(name);
    var list = users(db);
    for (var i = 0; i < list.length; i++) if (list[i].name === name && list[i].active) return list[i];
    return null;
  }
  function listUserNames(db) {
    return users(db).filter(function (u) { return u.active && u.pin; }).map(function (u) { return u.name; });
  }
  // роль по-русски для экрана входа (под именем мелко): {Вадим:'шеф', …}
  function listUserRoles(db) {
    var out = {};
    users(db).filter(function (u) { return u.active && u.pin; }).forEach(function (u) { out[u.name] = ROLE_HUMAN[u.role] || ''; });
    return out;
  }

  // ---------- сотрудники (только шеф) ----------
  var ROLE_WORD = { admin: 'админ', sous: 'су-шеф', cook: 'повар', waiter: 'официант', accountant: 'бухгалтер' };
  var ROLE_HUMAN = { admin: 'шеф', sous: 'су-шеф', cook: 'повар', waiter: 'официант', accountant: 'бухгалтер' };

  function listStaff(db, user) {
    if (!user || user.role !== 'admin') return fail('forbidden', 'Только для шефа');
    var order = { admin: 0, sous: 1, cook: 2, waiter: 3 };
    var list = users(db).map(function (u) {
      return { name: u.name, role: u.role, active: u.active, hasPin: !!u.pin, post: u.post, team: u.team || defTeam_(u.role) };
    });
    list.sort(function (a, b) {
      if (a.active !== b.active) return a.active ? -1 : 1;
      if (order[a.role] !== order[b.role]) return order[a.role] - order[b.role];
      return a.name.localeCompare(b.name, 'ru');
    });
    return { staff: list, me: user.name };
  }

  // p: { orig: прежнее имя ('' для нового), name, role, pin ('' — не менять), active: true/false }
  function saveStaff(db, user, p) {
    if (!user || user.role !== 'admin') return fail('forbidden', 'Только для шефа');
    p = p || {};
    var orig = str(p.orig), name = str(p.name).replace(/\s+/g, ' '), pin = str(p.pin);
    var newRole = ROLE_WORD[p.role] ? p.role : '';
    var active = p.active !== false;
    if (!name) return fail('bad', 'Впиши имя');
    if (name.length > 40) return fail('bad', 'Имя слишком длинное');
    if (/^[=+\-@]/.test(name)) return fail('bad', 'Имя не может начинаться с этого знака');
    if (!newRole) return fail('bad', 'Выбери роль');
    if (pin && !/^\d{4,8}$/.test(pin)) return fail('bad', 'PIN — от 4 до 8 цифр');
    var rows = db.get('users');
    var at = -1;
    if (orig) {
      for (var i = 0; i < rows.length; i++) if (str(rows[i].name) === orig) { at = i; break; }
      if (at < 0) return fail('not_found', 'Сотрудник не найден');
    } else if (!pin) return fail('bad', 'Придумай PIN новому сотруднику');
    for (var j = 0; j < rows.length; j++) {
      if (j !== at && low(rows[j].name) === low(name)) return fail('dup', 'Сотрудник «' + str(rows[j].name) + '» уже есть');
    }
    var post = str(p.post).slice(0, 40), team = TEAMS.indexOf(str(p.team)) >= 0 ? str(p.team) : '';
    var self = orig && orig === user.name;
    if (self && newRole !== 'admin') return fail('bad', 'Себе роль шефа убрать нельзя');
    if (self && !active) return fail('bad', 'Себе доступ закрыть нельзя');

    var details = [];
    if (at < 0) {
      rows.push({ name: name, pin: pin, role: ROLE_WORD[newRole], active: active ? 'да' : 'нет', post: post, team: team });
      details.push('роль: ' + ROLE_HUMAN[newRole]);
    } else {
      var r = rows[at], oldRole = role(r.role), oldActive = isActive(r.active);
      if (str(r.name) !== name) details.push('имя: ' + str(r.name) + ' → ' + name);
      if (oldRole !== newRole) details.push('роль: ' + ROLE_HUMAN[oldRole] + ' → ' + ROLE_HUMAN[newRole]);
      if (pin && pin !== str(r.pin)) details.push('PIN сменён');
      if (oldActive !== active) details.push(active ? 'доступ открыт' : 'доступ закрыт');
      if (p.post !== undefined && str(r.post) !== post) details.push('должность: ' + (post || '—'));
      if (p.team !== undefined && str(r.team) !== team) details.push('в графике: ' + (team || 'по роли'));
      if (!details.length) return { ok: true, unchanged: true };
      if (str(r.name) !== name) ['sched', 'marks', 'fines', 'swaps', 'subs'].forEach(function (t) { // имя сменили — график и табель переезжают с ним
        var a = db.get(t), ch = false; a.forEach(function (x) { if (str(x.user) === str(r.name)) { x.user = name; ch = true; } if (t === 'subs' && str(x['with']) === str(r.name)) { x['with'] = name; ch = true; } }); if (ch) db.set(t, a); });
      r.name = name; r.role = ROLE_WORD[newRole]; r.active = active ? 'да' : 'нет';
      if (p.post !== undefined) r.post = post;
      if (p.team !== undefined) r.team = team;
      if (pin) r.pin = pin;
    }
    db.set('users', rows);
    db.add('log', { time: nowIso(), user: user.name, cardId: '', cardName: name,
      action: at < 0 ? 'Новый сотрудник' : 'Сотрудник изменён', details: details.join('; ') });
    // свой PIN или имя сменил — старый вход больше не действует
    return { ok: true, relogin: !!(self && (name !== orig || (pin && details.indexOf('PIN сменён') >= 0))) };
  }

  // ---------- чтение ----------
  function signature(c,rows){
    return JSON.stringify([c.type,num(c.yield),str(c.yieldUnit),str(c.tech),
      rows.slice().sort(function(a,b){return Number(a.pos)-Number(b.pos);}).map(function(r){
        return [str(r.refCardId),str(r.name),num(r.gross),num(r.net),str(r.unit),str(r.note)];
      })]);
  }
  function readings(db,user){
    var seen=Object.create(null);
    if(user.role==='cook') db.get('acks').forEach(function(a){
      if(a.user===user.name) seen[a.cardId]=a.revision;
    });
    return seen;
  }
  function needsAck(user,c,seen){
    return user.role==='cook' && !!c.revision && seen[c.id]!==c.revision;
  }
  function acknowledge(db,user,p){
    if(user.role!=='cook')return fail('forbidden','Нет доступа');
    var c=db.get('cards').filter(function(x){return x.id===p.id && !x.deleted;})[0];
    if(!c || !c.revision || c.revision!==p.revision)
      return fail('changed','Карта изменилась. Открой её заново.');
    if(needsAck(user,c,readings(db,user))) db.add('acks',{
      time:nowIso(),user:user.name,cardId:c.id,cardName:c.name,revision:c.revision,changedAt:c.changedAt
    });
    return {ok:true};
  }

  // ---------- зачистки ----------
  // ПФ-«зачистка»: сырьё → чистый продукт (авокадо чищ., вырезка, лук…). prep: 'clean' — зачистка,
  // 'pf' — обычный ПФ (выбрано вручную), '' — само: ПФ из одного продукта считается зачисткой.
  function isClean(c, rowsOfCard) {
    if (c.type !== 'pf') return false;
    var p = str(c.prep);
    if (p === 'clean') return true;
    if (p === 'pf') return false;
    return rowsOfCard.length === 1 && !str(rowsOfCard[0].refCardId);
  }
  function round1(n) { return Math.round(n * 10) / 10; }
  // Акт разбора: пришло (брутто) → чистый вес (нетто), отход и выход считаются сами. Заполнять могут и повара.
  function saveAct(db, user, p) {
    if (!user || user.role === 'waiter' || user.role === 'accountant') return fail('forbidden', 'Нет доступа');
    p = p || {};
    var c = db.get('cards').filter(function (x) { return x.id === str(p.cardId) && !x.deleted; })[0];
    if (!c || c.type !== 'pf') return fail('not_found', 'Карта не найдена');
    var gross = num(p.gross), net = num(p.net);
    if (!(gross > 0)) return fail('bad', 'Укажи, сколько пришло (брутто)');
    if (!(net > 0)) return fail('bad', 'Укажи чистый вес (нетто)');
    if (net > gross) return fail('bad', 'Чистый вес не может быть больше брутто');
    var unit = UNITS.indexOf(str(p.unit)) >= 0 ? str(p.unit) : 'г';
    var act = { id: newId('a'), time: nowIso(), user: user.name, cardId: c.id, cardName: str(c.name),
      product: str(p.product).slice(0, 120), unit: unit, gross: gross, net: net,
      waste: Math.round((gross - net) * 1000) / 1000, note: str(p.note).slice(0, 300), photoId: str(p.photoId).split(',').filter(Boolean).slice(0, 6).join(',') };
    db.add('acts', act);
    db.add('log', { time: act.time, user: user.name, cardId: c.id, cardName: str(c.name), action: 'Акт разбора',
      details: 'Брутто ' + gross + ' ' + unit + ' → нетто ' + net + ' ' + unit + ', выход ' + round1(net / gross * 100) + '%' + (act.note ? '; ' + act.note : '') + (act.photoId ? '; фото: ' + act.photoId.split(',').length : '') });
    // последний акт = факт: выход сразу переносится в техкарту зачистки
    var ap = actToCard_(db, user, act);
    return { ok: true, id: act.id, applied: ap.ok ? round1(net / gross * 100) : '' };
  }
  function yieldIn_(c, unit) {
    var y = num(c.yield), yu = str(c.yieldUnit) || 'г';
    if (!(y > 0)) return '';
    if (yu === unit) return y;
    if (yu === 'кг' && unit === 'г') return y * 1000;
    if (yu === 'г' && unit === 'кг') return y / 1000;
    if (yu === 'л' && unit === 'мл') return y * 1000;
    if (yu === 'мл' && unit === 'л') return y / 1000;
    return '';
  }
  function lastAct_(db, cardId) {
    return db.get('acts').filter(function (x) { return x.cardId === cardId; })
      .sort(function (a, b) { return str(b.time) < str(a.time) ? -1 : str(b.time) > str(a.time) ? 1 : 0; })[0] || null;
  }
  // Выход акта → техкарта зачистки из одного продукта: нетто строки сохраняем, брутто по выходу акта.
  // Акт может записать и повар, поэтому правка техкарты идёт от его имени, но с правами на запись.
  function actToCard_(db, user, a) {
    var editor = canEdit(user) ? user : { name: user.name, role: 'sous' };
    var res = card(db, editor, a.cardId);
    if (res.error) return res;
    if (!res.card.clean || res.rows.length !== 1 || res.rows[0].refCardId) return fail('bad', 'Пересчёт работает для зачистки из одного продукта');
    var ratio = num(a.net) / num(a.gross);
    if (!(ratio > 0)) return fail('bad', 'В акте нет веса');
    var r = res.rows[0], c = res.card;
    // нетто зачистки = её выход (1 кг чищеного → столько-то сырья); если выхода нет — прежнее нетто строки
    var net = yieldIn_(c, r.unit);
    if (net === '') net = r.net !== '' ? r.net : num(a.net);
    var gross = Math.round(net / ratio * 10) / 10;
    if (r.gross !== '' && Math.abs(num(r.gross) - gross) < 0.05) return { ok: true, same: true };
    return save(db, editor, { card: { id: c.id, type: 'pf', name: c.name, section: c.section, yield: c.yield, yieldUnit: c.yieldUnit, tech: c.tech, prep: 'clean' },
      rows: [{ name: r.name, unit: r.unit, gross: gross, net: net, note: r.note }] });
  }
  function deleteAct(db, user, p) {
    if (!canEdit(user)) return fail('forbidden', 'Удалить акт может только шеф или су-шеф');
    var all = db.get('acts'), a = all.filter(function (x) { return x.id === str(p.id); })[0];
    if (!a) return fail('not_found', 'Акт не найден');
    var wasLast = (lastAct_(db, a.cardId) || {}).id === a.id;
    db.set('acts', all.filter(function (x) { return x.id !== a.id; }));
    var oldPhotoId = str(a.photoId);
    db.add('log', { time: nowIso(), user: user.name, cardId: a.cardId, cardName: a.cardName, action: 'Акт удалён',
      details: 'Акт от ' + str(a.time).slice(0, 10) + ' (' + a.user + '): брутто ' + a.gross + ' → нетто ' + a.net + ' ' + a.unit });
    // удалили последний акт — фактом становится предыдущий
    var prev = wasLast ? lastAct_(db, a.cardId) : null, back = '';
    if (prev && actToCard_(db, user, prev).ok) back = round1(num(prev.net) / num(prev.gross) * 100);
    return { ok: true, oldPhotoId: oldPhotoId, restored: back };
  }
  // Перенести выход из акта в техкарту зачистки: нетто строки сохраняем, брутто пересчитываем по выходу акта.
  function applyAct(db, user, p) {
    if (!canEdit(user)) return fail('forbidden', 'Менять техкарту может только шеф или су-шеф');
    var a = db.get('acts').filter(function (x) { return x.id === str(p.id); })[0];
    if (!a) return fail('not_found', 'Акт не найден');
    return actToCard_(db, user, a);
  }

  // ---------- смена: чек-лист су-шефа (один на смену) и план заготовок повара (сам себе) ----------
  var DEFAULT_TASKS = [
    { id: 't1', pos: 1, title: 'Открытие кухни', time: '', kind: 'check', active: 'да' },
    { id: 't2', pos: 2, title: 'Провести пятиминутку', time: '', kind: 'check', active: 'да' },
    { id: 't3', pos: 3, title: 'Закуп составить и отправить', time: '', kind: 'check', active: 'да' },
    { id: 't4', pos: 4, title: 'Проверка холодильников у поваров', time: '', kind: 'check', active: 'да' },
    { id: 't5', pos: 5, title: 'Бракераж: выборочно ПФ, мясо, курица, бульон, соусы', time: '', kind: 'brak', active: 'да' }
  ];
  function onShift(u) { return !!u && (u.role === 'admin' || u.role === 'sous' || u.role === 'cook'); }
  function day_(v) { v = str(v); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; }
  // дата из таблицы: Google Sheets мог превратить «2026-12-26» в дату (её читаем как ISO в UTC, полночь Алматы = 19:00 вчера)
  function dk_(v) {
    v = str(v);
    if (/^\d{4}-\d{2}-\d{2}T/.test(v)) { var t = Date.parse(v); if (!isNaN(t)) return new Date(t + 12 * 3600000).toISOString().slice(0, 10); }
    return v.slice(0, 10);
  }
  function tasks_(db) {
    var t = db.get('tasks');
    return (t.length ? t : DEFAULT_TASKS).map(function (x) {
      return { id: str(x.id), pos: num(x.pos) || 0, title: str(x.title), time: str(x.time), kind: str(x.kind) === 'brak' ? 'brak' : 'check', active: isActive(x.active) };
    }).sort(function (a, b) { return a.pos - b.pos; });
  }
  function getShift(db, user, p) {
    if (!onShift(user)) return fail('forbidden', 'Нет доступа');
    var d = day_(p && p.date); if (!d) return fail('bad', 'Нет даты');
    var edit = canEdit(user);
    var prep = db.get('prep').filter(function (x) { return dk_(x.date) === d && (edit || str(x.user) === user.name); }).map(function (x) {
      return { id: str(x.id), user: str(x.user), cardId: str(x.cardId), name: str(x.name), qty: num(x.qty), unit: str(x.unit), done: isActive(x.done) && str(x.done) !== '', doneAt: str(x.doneAt), doneBy: str(x.doneBy) };
    });
    var res = { date: d, prep: prep };
    if (edit) {
      res.tasks = tasks_(db).filter(function (t) { return t.active; });
      res.checks = db.get('checks').filter(function (x) { return dk_(x.date) === d; }).map(function (x) {
        return { id: str(x.id), taskId: str(x.taskId), title: str(x.title), user: str(x.user), time: str(x.time), note: str(x.note), ok: str(x.ok) };
      }).sort(function (a, b) { return a.time < b.time ? -1 : 1; });
    }
    return res;
  }
  function checkTask(db, user, p) {
    if (!canEdit(user)) return fail('forbidden', 'Чек-лист отмечают шеф и су-шефы');
    p = p || {};
    var d = day_(p.date); if (!d) return fail('bad', 'Нет даты');
    var t = tasks_(db).filter(function (x) { return x.id === str(p.taskId); })[0];
    if (!t) return fail('not_found', 'Пункт не найден');
    var note = str(p.note).slice(0, 300);
    if (t.kind === 'brak' && !note) return fail('bad', 'Напиши, что проверил');
    var ex = db.get('checks');
    if (p.id && ex.some(function (x) { return str(x.id) === str(p.id); })) return { ok: true, id: str(p.id) }; // повтор того же нажатия
    if (t.kind === 'check' && ex.some(function (x) { return dk_(x.date) === d && str(x.taskId) === t.id; })) return { ok: true, dup: true };
    var c = { id: cliId_(p.id, 'k'), date: d, taskId: t.id, title: t.title, user: user.name, time: nowIso(), note: note, ok: t.kind === 'brak' ? (p.ok === false || p.ok === 'нет' ? 'нет' : 'да') : '' };
    db.add('checks', c);
    return { ok: true, id: c.id };
  }
  function uncheckTask(db, user, p) {
    if (!canEdit(user)) return fail('forbidden', 'Нет доступа');
    var all = db.get('checks'), c = all.filter(function (x) { return str(x.id) === str(p && p.id); })[0];
    if (!c) return { ok: true, gone: true }; // уже снята
    if (str(c.user) !== user.name && user.role !== 'admin') return fail('forbidden', 'Снять может тот, кто отметил, или шеф');
    db.set('checks', all.filter(function (x) { return x !== c; }));
    return { ok: true };
  }
  function saveTasks(db, user, p) {
    if (!user || user.role !== 'admin') return fail('forbidden', 'Пункты чек-листа меняет шеф');
    var list = (p && p.tasks) || [], out = [], seen = {};
    for (var i = 0; i < list.length; i++) {
      var t = list[i] || {}, title = str(t.title).slice(0, 150);
      if (!title) continue;
      var id = str(t.id) && !seen[str(t.id)] ? str(t.id) : newId('t');
      seen[id] = true;
      out.push({ id: id, pos: out.length + 1, title: title, time: str(t.time).slice(0, 20), kind: t.kind === 'brak' ? 'brak' : 'check', active: 'да' });
    }
    if (!out.length) return fail('bad', 'Нужен хотя бы один пункт');
    db.set('tasks', out);
    db.add('log', { time: nowIso(), user: user.name, cardId: '', cardName: 'Чек-лист су-шефа', action: 'Пункты изменены', details: out.map(function (x) { return x.title + (x.time ? ' (' + x.time + ')' : ''); }).join('; ') });
    return { ok: true };
  }
  function addPrep(db, user, p) {
    if (!onShift(user)) return fail('forbidden', 'Нет доступа');
    p = p || {};
    var d = day_(p.date); if (!d) return fail('bad', 'Нет даты');
    var name = str(p.name).slice(0, 150), cid = str(p.cardId);
    if (cid) { var c = db.get('cards').filter(function (x) { return x.id === cid && !x.deleted; })[0]; if (c) name = str(c.name); else cid = ''; }
    if (!name) return fail('bad', 'Что заготовить?');
    if (p.id && db.get('prep').some(function (x) { return str(x.id) === str(p.id); })) return { ok: true, id: str(p.id) };
    var it = { id: cliId_(p.id, 'p'), date: d, user: user.name, cardId: cid, name: name, qty: num(p.qty), unit: UNITS.indexOf(str(p.unit)) >= 0 ? str(p.unit) : (num(p.qty) !== '' ? 'г' : ''), done: '', doneAt: '', doneBy: '' };
    db.add('prep', it);
    return { ok: true, id: it.id };
  }
  // ---------- ГРАФИК И ТАБЕЛЬ ----------
  // группы в графике (порядок строк); «нет» — человек не попадает в график и табель
  var TEAMS = ['Шеф', 'Су-шеф', 'ГЦ', 'ХЦ', 'Помощник', 'нет'];
  var SHIFTS = ['7:00-19:00', '12:00-00:00', '10:00-22:00', '10:00-19:00', '21:00-04:00', '7:00-00:00'];
  function defTeam_(r) { return r === 'admin' ? 'Шеф' : r === 'sous' ? 'Су-шеф' : r === 'cook' ? 'ГЦ' : 'нет'; }
  // keep: имена, у которых есть записи в периоде — уволенные остаются в табеле за свои месяцы
  function crew_(db, keep) {
    keep = keep || {};
    return users(db).filter(function (u) { return (u.active || keep[u.name]) && (u.role === 'admin' || u.role === 'sous' || u.role === 'cook'); })
      .map(function (u) { return { name: u.name, post: u.post, team: u.team || defTeam_(u.role), role: u.role, fired: !u.active }; })
      .filter(function (u) { return u.team !== 'нет'; })
      .sort(function (a, b) { var d = TEAMS.indexOf(a.team) - TEAMS.indexOf(b.team); return d || a.name.localeCompare(b.name, 'ru'); });
  }
  function shiftOk_(v) {
    v = str(v).replace(/\s+/g, '').replace(/[–—]/g, '-');
    if (v === 'вых' || v === '' || v === 'отп' || v === 'бол') return v;
    var m = /^(\d{1,2}):?(\d{2})?-(\d{1,2}):?(\d{2})?$/.exec(v);
    if (!m || +m[1] > 24 || +m[3] > 24) return null;
    return (+m[1]) + ':' + (m[2] || '00') + '-' + ('0' + (+m[3])).slice(-2) + ':' + (m[4] || '00'); // как в твоём графике: 7:00-19:00, 12:00-00:00
  }
  function markOk_(v) {
    v = str(v).replace(',', '.').replace('−', '-');
    if (v === '' || v === '+' || v === '++' || v === '-' || v === 'отп' || v === 'бол') return v;
    var n = Number(v); return isFinite(n) && n > 0 && n <= 3 ? String(Math.round(n * 100) / 100) : null;
  }
  function swapOk_(v) { v = str(v); return v === '' || (TEAMS.indexOf(v) >= 0 && v !== 'нет') ? v : null; }
  function subOk_(v) { v = str(v).trim(); return v.length <= 60 ? v : null; }
  function getTeam(db, user, p) {
    var books = !!user && user.role === 'accountant';
    if (!onShift(user) && !books) return fail('forbidden', 'Нет доступа');
    p = p || {};
    var from = day_(p.from), to = day_(p.to); if (!from || !to || to < from) return fail('bad', 'Нет периода');
    var edit = canEdit(user), all = edit || books;
    var inR = function (x) { var d = dk_(x.date); return d >= from && d <= to; };
    var sched = {}, marks = {}, keep = {};
    db.get('sched').forEach(function (x) { if (inR(x)) { sched[str(x.user) + '|' + dk_(x.date)] = str(x.shift); keep[str(x.user)] = 1; } });
    db.get('marks').forEach(function (x) { if (inR(x)) { keep[str(x.user)] = 1; if (all || str(x.user) === user.name) marks[str(x.user) + '|' + dk_(x.date)] = str(x.mark); } });
    var swaps = {}; db.get('swaps').forEach(function (x) { if (inR(x) && (all || str(x.user) === user.name)) swaps[str(x.user) + '|' + dk_(x.date)] = str(x.team); });
    var subs = {}; db.get('subs').forEach(function (x) { if (inR(x) && (all || str(x.user) === user.name || str(x['with']) === user.name)) subs[str(x.user) + '|' + dk_(x.date)] = str(x['with']); });
    var fines = all ? db.get('fines').filter(inR).map(function (x) { return { id: str(x.id), date: dk_(x.date), user: str(x.user), amount: num(x.amount), reason: str(x.reason), by: str(x.by) }; }) : [];
    return { from: from, to: to, crew: crew_(db, keep), sched: sched, marks: marks, swaps: swaps, subs: subs, fines: fines, edit: edit, all: all, shifts: SHIFTS, teams: TEAMS };
  }
  function upsert_(db, t, field, items, check) {
    var a = db.get(t), idx = {}, ch = false, bad = 0;
    a.forEach(function (x, i) { idx[str(x.user) + '|' + dk_(x.date)] = i; });
    items.forEach(function (it) {
      var d = day_(it.date), u = str(it.user), v = check(it[field]);
      if (!d || !u || v === null) { bad++; return; }
      var k = u + '|' + d, i = idx[k];
      if (v === '') { if (i !== undefined) { a[i] = null; delete idx[k]; ch = true; } return; }
      if (i !== undefined) { if (str(a[i][field]) !== v) { a[i][field] = v; a[i].at = nowIso(); ch = true; } return; }
      var o = { id: newId(t.charAt(0)), date: d, user: u, at: nowIso() }; o[field] = v; a.push(o); idx[k] = a.length - 1; ch = true;
    });
    if (ch) db.set(t, a.filter(Boolean));
    return bad;
  }
  // пачка правок графика/табеля + свежие данные периода в ответе
  function teamOps(db, user, p) {
    if (!canEdit(user)) return fail('forbidden', 'График и табель правят шеф и су-шефы');
    p = p || {};
    var sch = [], mk = [], sw = [], sb = [], errors = [];
    ((p.ops) || []).slice(0, 400).forEach(function (o) {
      if (!o) return;
      if (o.a === 'sched') sch.push(o);
      else if (o.a === 'mark') mk.push(o);
      else if (o.a === 'swap') sw.push(o);
      else if (o.a === 'sub') sb.push(o);
      else if (o.a === 'fine') {
        var d = day_(o.date), am = num(o.amount);
        if (!d || !str(o.user) || !(am > 0)) { errors.push('Штраф: впиши сумму'); return; }
        db.add('fines', { id: newId('f'), date: d, user: str(o.user), amount: am, reason: str(o.reason).slice(0, 200), by: user.name, at: nowIso() });
      } else if (o.a === 'unfine') {
        var f = db.get('fines'); var left = f.filter(function (x) { return str(x.id) !== str(o.id); }); if (left.length !== f.length) db.set('fines', left);
      }
    });
    if (sch.length && upsert_(db, 'sched', 'shift', sch, shiftOk_)) errors.push('Не понял время смены. Пиши так: 7:00-19:00');
    if (mk.length) { mk.forEach(function (m) { m.by = user.name; }); if (upsert_(db, 'marks', 'mark', mk, markOk_)) errors.push('Отметка: +, ++, − или доля смены (0,5)'); }
    if (sw.length) { sw.forEach(function (m) { m.by = user.name; }); if (upsert_(db, 'swaps', 'team', sw, swapOk_)) errors.push('Цех не распознан'); }
    if (sb.length && upsert_(db, 'subs', 'with', sb, subOk_)) errors.push('Замена: не понял, кого заменил');
    var r = getTeam(db, user, p); r.errors = errors; return r;
  }
  // пачка действий со «Смены» одним запросом + свежая смена в ответе
  function shiftOps(db, user, p) {
    if (!onShift(user)) return fail('forbidden', 'Нет доступа');
    var fns = { checkTask: checkTask, uncheckTask: uncheckTask, addPrep: addPrep, setPrep: setPrep }, errors = [];
    ((p && p.ops) || []).slice(0, 40).forEach(function (o) {
      var f = o && fns[o.a]; if (!f) return;
      var r = f(db, user, o.p || {});
      if (r && r.error) errors.push(r.message || r.error);
    });
    return { ok: true, errors: errors, shift: getShift(db, user, { date: p && p.date }) };
  }
  function setPrep(db, user, p) {
    if (!onShift(user)) return fail('forbidden', 'Нет доступа');
    var all = db.get('prep'), it = all.filter(function (x) { return str(x.id) === str(p && p.id); })[0];
    if (!it) return p && p.remove ? { ok: true, gone: true } : fail('not_found', 'Пункт не найден');
    if (str(it.user) !== user.name && !canEdit(user)) return fail('forbidden', 'Это не твой план');
    if (p.remove) {
      if (str(it.done) && !canEdit(user)) return fail('bad', 'Выполненное удалить может только су-шеф');
      db.set('prep', all.filter(function (x) { return x !== it; }));
      return { ok: true };
    }
    it.done = p.done ? 'да' : ''; it.doneAt = p.done ? nowIso() : ''; it.doneBy = p.done ? user.name : '';
    db.set('prep', all);
    return { ok: true };
  }

  // ---------- для бухгалтера: какие зачистки поменяли выход и ещё не внесены в iiko ----------
  function cleanCoefs_(db) {
    var cards = db.get('cards'), rows = db.get('rows'), acts = db.get('acts'), sent = db.get('iiko');
    var rowsBy = {}, lastSent = {}, lastA = {};
    rows.forEach(function (r) { (rowsBy[r.cardId] = rowsBy[r.cardId] || []).push(r); });
    sent.forEach(function (s) { if (!lastSent[s.cardId] || str(s.time) > str(lastSent[s.cardId].time)) lastSent[s.cardId] = s; });
    acts.forEach(function (a) { if (!lastA[a.cardId] || str(a.time) > str(lastA[a.cardId].time)) lastA[a.cardId] = a; });
    var out = [];
    cards.forEach(function (c) {
      var rs = rowsBy[c.id] || [];
      if (c.deleted || !isClean(c, rs) || rs.length !== 1 || str(rs[0].refCardId)) return;
      var g = num(rs[0].gross), n = num(rs[0].net);
      if (!(g > 0) || !(n > 0)) return;
      var coef = Math.round(g / n * 1000) / 1000, s = lastSent[c.id], a = lastA[c.id];
      out.push({ id: c.id, name: str(c.name), iikoCode: str(c.iikoCode), product: str(rs[0].name), coef: coef, yieldPct: round1(n / g * 100),
        sentCoef: s ? num(s.coef) : '', sentYield: s ? num(s.yieldPct) : '', sentAt: s ? str(s.time) : '',
        pending: s ? Math.abs(num(s.coef) - coef) > 0.0005 : !!a,
        act: a ? { time: str(a.time), user: str(a.user), gross: num(a.gross), net: num(a.net), unit: str(a.unit), photoId: str(a.photoId), note: str(a.note) } : null });
    });
    return out;
  }
  // ---------- состав для официантов из техкарты (без граммовок) ----------
  var GUEST_SKIP = /^(соль|вода|лёд|лед|перец ч[её]рный|масло растительное|масло для фритюра|фритюр)/;
  function guestName_(n) {
    n = str(n).replace(/\([^)]*\)/g, ' ')
      .replace(/(^|\s)(п\/ф|пф|ПФ|п\.ф\.?)(?=\s|$|[.,])/gi, ' ')
      .replace(/\b(кухня|бар|стафф|заготовка)\b/gi, ' ')
      .replace(/(^|\s)(кухня|бар|стафф|заготовка)(?=\s|$)/gi, ' ')
      .replace(/в\s*ассорт\.?(имент[еа]?)?/gi, ' ')
      .replace(/[\s.,;:–—-]+$/g, '').replace(/^[\s.,;:–—-]+/, '').replace(/\s+/g, ' ').trim();
    if (!n) return '';
    return /^[А-ЯЁA-Z]{2,}/.test(n) ? n : n.charAt(0).toLowerCase() + n.slice(1);
  }
  function guestFromRows(rows) {
    var seen = {}, out = [];
    (rows || []).forEach(function (r) {
      var n = guestName_(r.name);
      if (!n || GUEST_SKIP.test(n.toLowerCase()) || seen[n.toLowerCase()]) return;
      seen[n.toLowerCase()] = 1; out.push(n);
    });
    if (!out.length) return '';
    var s = out.join(', ');
    return s.charAt(0).toUpperCase() + s.slice(1) + '.';
  }
  // заполнить «Состав для гостя» во всех блюдах, где он пустой. preview:true — только показать
  function fillGuest(db, user, p) {
    if (!user || user.role !== 'admin') return fail('forbidden', 'Только шеф');
    p = p || {};
    var cards = db.get('cards'), rows = db.get('rows'), by = {};
    rows.forEach(function (r) { (by[r.cardId] = by[r.cardId] || []).push(r); });
    var items = [];
    cards.forEach(function (c) {
      if (c.type !== 'dish' || str(c.deleted) || str(c.guestIngredients).trim()) return;
      var rr = (by[c.id] || []).sort(function (a, b) { return num(a.pos) - num(b.pos); });
      var g = guestFromRows(rr);
      if (!g) return;
      items.push({ id: c.id, name: str(c.name), text: g });
      if (!p.preview) c.guestIngredients = g;
    });
    if (!p.preview && items.length) {
      db.set('cards', cards);
      db.add('log', { time: nowIso(), user: user.name, cardId: '', cardName: 'Составы для официантов', action: 'Заполнено из техкарт', details: items.length + ' блюд' });
    }
    return { ok: true, items: items };
  }
  function canBooks(u) { return canEdit(u) || (!!u && u.role === 'accountant'); }
  function iikoReport(db, user) {
    if (!canBooks(user)) return fail('forbidden', 'Нет доступа');
    var all = cleanCoefs_(db).sort(function (a, b) { return a.name.localeCompare(b.name, 'ru'); });
    return { items: all.filter(function (x) { return x.pending; }),
      all: all.map(function (x) { return { id: x.id, name: x.name, yieldPct: x.yieldPct, coef: x.coef, actAt: x.act ? x.act.time : '' }; }) };
  }
  function iikoMark(db, user, p) {
    if (!canBooks(user)) return fail('forbidden', 'Нет доступа');
    var ids = {}; ((p && p.ids) || []).forEach(function (i) { ids[str(i)] = true; });
    var now = nowIso(), n = 0;
    cleanCoefs_(db).forEach(function (x) {
      if (!ids[x.id]) return;
      db.add('iiko', { time: now, user: user.name, cardId: x.id, cardName: x.name, coef: x.coef, yieldPct: x.yieldPct });
      n++;
    });
    if (n) db.add('log', { time: now, user: user.name, cardId: '', cardName: 'iiko', action: 'Внесено в iiko', details: n + ' ' + (n === 1 ? 'зачистка' : 'зачисток') });
    return { ok: true, marked: n };
  }

  // Явный список полей для зала. Состав кухни и ПФ не читаются.
  function service(db,user){
    if(!canEdit(user) && (!user || user.role!=='waiter'))return fail('forbidden','Нет доступа');
    var dishes=db.get('cards').filter(function(c){
      return c.type==='dish' && !c.deleted && c.hideService!=='да';
    }).map(function(c){
      return {id:str(c.id),name:str(c.name),halls:str(c.halls),menuSection:str(c.menuSection),
        photoId:str(c.photoId),special:c.special==='да',guestIngredients:str(c.guestIngredients),pitch:str(c.pitch)};
    });
    return {dishes:dishes};
  }
  function index(db, user) {
    var receipts=readings(db,user);
    var me = { name: user.name, role: user.role };
    if (user.role === 'waiter') return { cards: [], me: me, canEdit: false };
    var edit = canEdit(user);
    var rows = db.get('rows');
    var ing = {};
    var rowsBy = {};
    rows.forEach(function (r) { (ing[r.cardId] = ing[r.cardId] || []).push(str(r.name)); (rowsBy[r.cardId] = rowsBy[r.cardId] || []).push(r); });
    var cards = db.get('cards').filter(function (c) { return edit || !c.deleted; }).map(function (c) {
      return {
        id: c.id, type: c.type === 'pf' ? 'pf' : 'dish', name: str(c.name), section: str(c.section),
        menuSection: str(c.menuSection), halls: str(c.halls), yield: num(c.yield), yieldUnit: str(c.yieldUnit) || 'г',
        special:c.special==='да', ready: edit && c.ready==='да', clean: isClean(c, rowsBy[c.id] || []), pending: needsAck(user,c,receipts), photoId: str(c.photoId), deleted: c.deleted ? 1 : 0, ing: (ing[c.id] || []).join(' · ')
      };
    });
    var res = { cards: cards, me: me, canEdit: edit, menuOrder: MENU_ORDER };
    if (edit) {
      var seen = {};
      rows.forEach(function (r) {
        if (str(r.refCardId)) return;
        var k = low(r.name);
        if (k && !seen[k]) seen[k] = { name: str(r.name), unit: str(r.unit) || 'г' };
      });
      res.ingredients = Object.keys(seen).map(function (k) { return seen[k]; })
        .sort(function (a, b) { return a.name.localeCompare(b.name, 'ru'); });
    }
    return res;
  }

  function card(db, user, id) {
    if (user.role === 'waiter') return fail('forbidden', 'Нет доступа');
    var edit = canEdit(user);
    var cards = db.get('cards');
    var byId = {};
    cards.forEach(function (c) { byId[c.id] = c; });
    var c = byId[id];
    if (!c || (c.deleted && !edit)) return fail('not_found', 'Карта не найдена');
    var all = db.get('rows');
    var rows = all.filter(function (r) { return r.cardId === id; })
      .sort(function (a, b) { return (num(a.pos) || 0) - (num(b.pos) || 0); })
      .map(function (r) {
        var o = { refCardId: str(r.refCardId), name: str(r.name), unit: str(r.unit) || 'г', gross: num(r.gross), net: num(r.net), note: str(r.note) };
        if (o.refCardId) {
          var ref = byId[o.refCardId];
          if (ref) o.name = str(ref.name);
          o.refMissing = !ref || !!(ref.deleted);
        }
        return o;
      });
    var usedIds = {};
    all.forEach(function (r) { if (r.refCardId === id) usedIds[r.cardId] = true; });
    var usedIn = Object.keys(usedIds).map(function (k) { return byId[k]; })
      .filter(function (x) { return x && !x.deleted; })
      .map(function (x) { return { id: x.id, name: str(x.name), type: x.type === 'pf' ? 'pf' : 'dish' }; })
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'ru'); });
    if (!edit) db.add('views', { time: nowIso(), user: user.name, cardId: id, cardName: str(c.name) });
    var clean = isClean(c, all.filter(function (r) { return r.cardId === id; }));
    var acts = clean ? db.get('acts').filter(function (a) { return a.cardId === id; }).map(function (a) {
      return { id: str(a.id), time: str(a.time), user: str(a.user), product: str(a.product), unit: str(a.unit) || 'г',
        gross: num(a.gross), net: num(a.net), waste: num(a.waste), note: str(a.note), photoId: str(a.photoId) };
    }).sort(function (x, y) { return x.time < y.time ? 1 : -1; }) : [];
    return {
      card: {
        id: c.id, type: c.type === 'pf' ? 'pf' : 'dish', name: str(c.name), section: str(c.section),
        menuSection: str(c.menuSection), halls: str(c.halls), yield: num(c.yield), yieldUnit: str(c.yieldUnit) || 'г',
        special:c.special==='да',hideService:edit && c.hideService==='да',
        guestIngredients:edit?str(c.guestIngredients):'',pitch:edit?str(c.pitch):'',
        allergens:str(c.allergens),serveTime:str(c.serveTime),prep:str(c.prep),clean:clean,ready:edit && c.ready==='да',
        tech: c.tech == null ? '' : String(c.tech), photoId: str(c.photoId), iikoCode: str(c.iikoCode),
        deleted: str(c.deleted), updatedAt: str(c.updatedAt), updatedBy: str(c.updatedBy), pending: needsAck(user,c,readings(db,user)), revision: str(c.revision), changedAt: str(c.changedAt)
      },
      rows: rows,
      usedIn: usedIn,
      acts: acts
    };
  }

  // ---------- запись ----------
  function rowKey(r) { return r.refCardId ? 'pf:' + r.refCardId : 'i:' + low(r.name); }
  function fmtQty(r) {
    var parts = [];
    if (r.gross !== '') parts.push('бр ' + r.gross);
    if (r.net !== '') parts.push('нт ' + r.net);
    return parts.length ? parts.join('/') + ' ' + (r.unit || '') : '';
  }

  function diff(old, oldRows, c, newRows) {
    if (!old) return 'Новая карта, строк в составе: ' + newRows.length;
    var d = [];
    function f(label, a, b) { if (str(a) !== str(b)) d.push(label + ': ' + (str(a) || '—') + ' → ' + (str(b) || '—')); }
    f('Название', old.name, c.name);
    f('Тип', old.type === 'pf' ? 'ПФ' : 'Блюдо', c.type === 'pf' ? 'ПФ' : 'Блюдо');
    f('Цех', old.section, c.section);
    f('Раздел меню', old.menuSection, c.menuSection);
    if(str(old.special)!==c.special)d.push(c.special?'Перенесено в спешлы':'Возвращено в основное меню');
    if(str(old.hideService)!==c.hideService)d.push(c.hideService?'Скрыто от зала':'Открыто для зала');
    f('Аллергены', old.allergens, c.allergens);
    f('Время отдачи', old.serveTime, c.serveTime);
    if (str(old.prep) !== str(c.prep) && c.prep) d.push(c.prep === 'clean' ? 'Отнесено к зачисткам' : 'Отнесено к обычным ПФ');
    if(str(old.pitch)!==c.pitch || str(old.guestIngredients)!==c.guestIngredients)d.push('Изменено описание для зала');
    f('Залы', old.halls, c.halls);
    if (str(num(old.yield)) + str(old.yieldUnit) !== str(c.yield) + str(c.yieldUnit)) {
      d.push('Выход: ' + (str(num(old.yield)) || '—') + ' ' + str(old.yieldUnit) + ' → ' + (str(c.yield) || '—') + ' ' + c.yieldUnit);
    }
    if (str(old.tech) !== str(c.tech)) d.push('Технология изменена');
    var om = {}, nm = {};
    oldRows.forEach(function (r) { om[rowKey(r)] = r; });
    newRows.forEach(function (r) { nm[rowKey(r)] = r; });
    newRows.forEach(function (r) {
      var o = om[rowKey(r)];
      if (!o) d.push('+ ' + r.name + (fmtQty(r) ? ' ' + fmtQty(r) : ''));
      else {
        var oq = fmtQty({ gross: num(o.gross), net: num(o.net), unit: str(o.unit) || 'г' }), nq = fmtQty(r);
        if (oq !== nq) d.push(r.name + ': ' + (oq || '—') + ' → ' + (nq || '—'));
      }
    });
    oldRows.forEach(function (r) { if (!nm[rowKey(r)]) d.push('− ' + str(r.name)); });
    var s = d.join('; ');
    return s.length > 1500 ? s.slice(0, 1500) + '…' : s;
  }

  function save(db, user, p) {
    if (!canEdit(user)) return fail('forbidden', 'Редактировать может только шеф или су-шеф');
    p = p || {};
    var inC = p.card || {};
    var name = str(inC.name);
    if (!name) return fail('bad', 'Нужно название');
    var type = inC.type === 'pf' ? 'pf' : 'dish';
    var cards = db.get('cards');
    var id = str(inC.id);
    var isNew = !id;
    if (isNew) id = newId('c');
    var old = null, oldIdx = -1;
    for (var i = 0; i < cards.length; i++) if (cards[i].id === id) { old = cards[i]; oldIdx = i; }
    if (!isNew && !old) return fail('not_found', 'Карта не найдена — возможно, её удалили');
    for (var j = 0; j < cards.length; j++) {
      var o = cards[j];
      if (o.id !== id && !o.deleted && low(o.name) === low(name) && (o.type === 'pf' ? 'pf' : 'dish') === type) {
        return fail('dup', (type === 'pf' ? 'ПФ' : 'Блюдо') + ' с таким названием уже есть');
      }
    }
    var halls = str(inC.halls).split(',').map(str).filter(function (h) { return HALLS.indexOf(h) >= 0; }).join(',');
    var now = nowIso();
    var c = {
      id: id, type: type, name: name,
      section: SECTIONS.indexOf(str(inC.section)) >= 0 ? str(inC.section) : '',
      menuSection: type === 'dish' ? str(inC.menuSection) : '',
      halls: type === 'dish' ? halls : '',
      yield: num(inC.yield), yieldUnit: UNITS.indexOf(str(inC.yieldUnit)) >= 0 ? str(inC.yieldUnit) : 'г',
      tech: String(inC.tech == null ? '' : inC.tech).replace(/\s+$/, ''),
      photoId: old ? str(old.photoId) : '',
      iikoCode: old ? str(old.iikoCode) : str(inC.iikoCode),
      deleted: old ? str(old.deleted) : '',
      createdAt: old ? str(old.createdAt) : now,
      updatedAt: now, updatedBy: user.name
    };
    // аллергены и время отдачи — только у блюд
    ['allergens','serveTime'].forEach(function(k){
      var v=inC[k]===undefined ? (old && old[k]) : inC[k];
      c[k]=type==='dish' ? str(v).slice(0, k==='serveTime'?20:300) : '';
    });
    // «заполнено полностью» — отметка шефа
    var readyIn = inC.ready === undefined ? (old && old.ready) : inC.ready;
    c.ready = readyIn === true || readyIn === 'да' ? 'да' : '';
    var prepIn = inC.prep === undefined ? (old && old.prep) : inC.prep;
    c.prep = type === 'pf' && (prepIn === 'clean' || prepIn === 'pf') ? prepIn : '';
    ['special','hideService','pitch','guestIngredients'].forEach(function(k){
      var value=inC[k]===undefined ? (old && old[k]) : inC[k];
      c[k]=type!=='dish'?'':(k==='special'||k==='hideService')?(value===true||value==='да'?'да':''):str(value);
    });
    // пустой «Состав для гостя» собираем из состава техкарты
    if (type === 'dish' && !c.guestIngredients) c.guestIngredients = guestFromRows(p.rows || []);
    var byId = {};
    cards.forEach(function (x) { byId[x.id] = x; });
    var newRows = [];
    var src = p.rows || [];
    for (var k = 0; k < src.length; k++) {
      var r = src[k] || {};
      var ref = str(r.refCardId);
      var row = { id: newId('r'), cardId: id, pos: newRows.length + 1, refCardId: ref, name: str(r.name),
                  unit: UNITS.indexOf(str(r.unit)) >= 0 ? str(r.unit) : 'г', gross: num(r.gross), net: num(r.net), note: str(r.note) };
      if (ref) {
        if (ref === id) return fail('cycle', 'ПФ не может входить сам в себя');
        var rc = byId[ref];
        if (!rc) return fail('bad', 'ПФ «' + row.name + '» не найден — возможно, его удалили');
        row.name = str(rc.name);
      }
      if (!row.name) continue;
      newRows.push(row);
    }
    var all = db.get('rows');
    var others = all.filter(function (r) { return r.cardId !== id; });
    var oldRows = all.filter(function (r) { return r.cardId === id; });
    // защита от кольца: А входит в Б, Б входит в А
    var edges = {};
    others.concat(newRows).forEach(function (r) {
      if (r.refCardId) (edges[r.cardId] = edges[r.cardId] || []).push(r.refCardId);
    });
    var seen = {}, stack = (edges[id] || []).slice();
    while (stack.length) {
      var n = stack.pop();
      if (n === id) return fail('cycle', 'Получается кольцо: один из ПФ в составе сам содержит эту карту');
      if (seen[n]) continue;
      seen[n] = true;
      (edges[n] || []).forEach(function (m) { stack.push(m); });
    }
    var changed = old && signature(old,oldRows)!==signature(c,newRows);
    c.revision=changed ? newId('rev') : (old && old.revision || '');
    c.changedAt=changed ? now : (old && old.changedAt || '');
    var details = diff(old, oldRows, c, newRows);
    if (old) cards[oldIdx] = c; else cards.push(c);
    db.set('cards', cards);
    db.set('rows', others.concat(newRows));
    db.add('log', { time: now, user: user.name, cardId: id, cardName: name, action: isNew ? 'Создана' : 'Изменена', details: details });
    return { ok: true, id: id };
  }

  // ---------- импорт техкарт (из iiko), только шеф ----------
  // p.data = { cards:[{key, id?, type, name, section?, menuSection?, halls?, yield, yieldUnit, iikoCode?, delete?}],
  //            rows:[{card:key, ref:key|'', name, unit, gross?, net, note?}] }
  // p.dryRun = true — только посчитать, ничего не записывать.
  // Карта ищется по id, потом по коду iiko, потом по названию того же типа. Состав заменяется целиком,
  // фото и технология остаются.
  function importCards(db, user, p) {
    if (!user || user.role !== 'admin') return fail('forbidden', 'Импорт — только для шефа');
    var data = (p && p.data) || {};
    var inCards = data.cards || [], inRows = data.rows || [];
    if (!inCards.length) return fail('bad', 'В файле нет карт');
    var cards = db.get('cards'), rows = db.get('rows');
    var byId = {}, byCode = {}, byName = {};
    cards.forEach(function (c) {
      byId[c.id] = c;
      if (str(c.iikoCode)) byCode[(c.type === 'pf' ? 'pf' : 'dish') + '|' + str(c.iikoCode)] = c;
      if (!c.deleted) byName[(c.type === 'pf' ? 'pf' : 'dish') + '|' + low(c.name)] = c;
    });
    var hasRows = {};
    rows.forEach(function (r) { hasRows[r.cardId] = true; });
    var now = nowIso(), keyToId = {}, plan = [], st = { created: 0, updated: 0, overwritten: 0, trashed: 0, rows: 0, links: 0 };
    var overwrittenNames = [], seenKey = {};
    for (var i = 0; i < inCards.length; i++) {
      var ic = inCards[i] || {};
      var k = str(ic.key), type = ic.type === 'pf' ? 'pf' : 'dish', name = str(ic.name);
      if (!k || seenKey[k]) return fail('bad', 'Повтор или пустой ключ карты в файле: ' + k);
      seenKey[k] = true;
      var ex = (str(ic.id) && byId[str(ic.id)]) || (str(ic.iikoCode) && byCode[type + '|' + str(ic.iikoCode)]) || byName[type + '|' + low(name)] || null;
      if (ic['delete']) { if (ex && !ex.deleted) { plan.push({ trash: ex }); st.trashed++; } continue; }
      if (!name) return fail('bad', 'Карта без названия в файле');
      if (ex) { st.updated++; if (hasRows[ex.id]) { st.overwritten++; if (overwrittenNames.length < 30) overwrittenNames.push(str(ex.name)); } }
      else st.created++;
      var id = ex ? ex.id : newId('c');
      keyToId[k] = id;
      plan.push({ ex: ex, id: id, ic: ic, type: type, name: ex && type === 'dish' && ex.menuSection ? str(ex.name) : name });
    }
    // строки
    var newRows = [], byCard = {};
    for (var j = 0; j < inRows.length; j++) {
      var r = inRows[j] || {};
      var cid = keyToId[str(r.card)];
      if (!cid) continue;
      var ref = str(r.ref) ? keyToId[str(r.ref)] || '' : '';
      // ссылка на ПФ, которого нет в файле, но он уже есть в приложении: по коду iiko
      if (!ref && str(r.refCode)) { var rc = byCode['pf|' + str(r.refCode)]; if (rc && !rc.deleted) ref = rc.id; }
      if (ref === cid) ref = '';
      byCard[cid] = (byCard[cid] || 0) + 1;
      newRows.push({ id: newId('r'), cardId: cid, pos: byCard[cid], refCardId: ref, name: str(r.name),
        unit: UNITS.indexOf(str(r.unit)) >= 0 ? str(r.unit) : 'г', gross: num(r.gross), net: num(r.net), note: str(r.note) });
      if (ref) st.links++;
    }
    st.rows = newRows.length;
    // кольца
    var touched = {};
    plan.forEach(function (x) { if (x.id) touched[x.id] = true; });
    var all = rows.filter(function (r) { return !touched[r.cardId]; }).concat(newRows);
    // relink: строки-текст («Кинза пф») во всех картах становятся ссылкой на ПФ из файла или уже существующий,
    // остальные карты не перезаписываются. data.relink = [{names:[...], to:key | toName, note?}]
    st.relinked = 0;
    var relinkCards = {};
    (data.relink || []).forEach(function (rl) {
      var to = str(rl.to) ? keyToId[str(rl.to)] : '';
      if (!to && str(rl.toName)) { var tc = byName['pf|' + low(rl.toName)]; if (tc) to = tc.id; }
      if (!to) return;
      var toName = '';
      plan.forEach(function (x) { if (x.id === to) toName = x.name; });
      if (!toName && byId[to]) toName = str(byId[to].name);
      var nm = {}; (rl.names || []).forEach(function (n) { nm[low(n)] = true; });
      all.forEach(function (r) {
        if (str(r.refCardId) || !nm[low(r.name)] || r.cardId === to) return;
        r.refCardId = to; r.name = toName;
        if (str(rl.note) && str(r.note).toLowerCase().indexOf(low(rl.note)) < 0) r.note = str(r.note) ? str(r.note) + '; ' + str(rl.note) : str(rl.note);
        st.relinked++; relinkCards[r.cardId] = true;
      });
    });
    var edges = {};
    all.forEach(function (r) { if (r.refCardId) (edges[r.cardId] = edges[r.cardId] || []).push(r.refCardId); });
    var state = {}, names = {};
    plan.forEach(function (x) { if (x.id) names[x.id] = x.name; });
    function visit(n) {
      if (state[n] === 1) return n;
      if (state[n] === 2) return null;
      state[n] = 1;
      var e = edges[n] || [];
      for (var q = 0; q < e.length; q++) { var c = visit(e[q]); if (c) return c; }
      state[n] = 2; return null;
    }
    for (var n in edges) { var cyc = visit(n); if (cyc) return fail('cycle', 'В файле кольцо из ПФ: «' + (names[cyc] || (byId[cyc] && byId[cyc].name) || cyc) + '» входит сам в себя'); }
    if (p.dryRun) return { ok: true, dryRun: true, stats: st, overwritten: overwrittenNames };
    // запись
    var idx = {}, oldRowsOf = {}, newRowsOf = {};
    cards.forEach(function (c, ii) { idx[c.id] = ii; });
    rows.forEach(function (r) { (oldRowsOf[r.cardId] = oldRowsOf[r.cardId] || []).push(r); });
    newRows.forEach(function (r) { (newRowsOf[r.cardId] = newRowsOf[r.cardId] || []).push(r); });
    plan.forEach(function (x) {
      if (x.trash) { x.trash.deleted = now; x.trash.updatedAt = now; x.trash.updatedBy = user.name; return; }
      var ic = x.ic, ex = x.ex;
      var halls = ic.halls != null && str(ic.halls) ? str(ic.halls).split(',').map(str).filter(function (h) { return HALLS.indexOf(h) >= 0; }).join(',') : (ex ? str(ex.halls) : '');
      var c = {
        id: x.id, type: x.type, name: x.name,
        section: SECTIONS.indexOf(str(ic.section)) >= 0 ? str(ic.section) : (ex ? str(ex.section) : ''),
        menuSection: x.type === 'dish' ? (str(ic.menuSection) || (ex ? str(ex.menuSection) : '')) : '',
        halls: x.type === 'dish' ? halls : '',
        yield: num(ic.yield), yieldUnit: UNITS.indexOf(str(ic.yieldUnit)) >= 0 ? str(ic.yieldUnit) : 'г',
        tech: ex ? (ex.tech == null ? '' : String(ex.tech)) : '',
        photoId: ex ? str(ex.photoId) : '', iikoCode: str(ic.iikoCode) || (ex ? str(ex.iikoCode) : ''),
        deleted: ex ? str(ex.deleted) : '', createdAt: ex ? str(ex.createdAt) : now, updatedAt: now, updatedBy: user.name
      };
      // поля зала и спешлов: у существующей карты не трогаем, если файл их не задаёт
      ['special', 'hideService'].forEach(function (f) {
        var v = ic[f] === undefined ? (ex ? ex[f] : '') : ic[f];
        c[f] = x.type === 'dish' && (v === true || v === 'да') ? 'да' : '';
      });
      c.guestIngredients = x.type === 'dish' && ex ? str(ex.guestIngredients) : '';
      c.pitch = x.type === 'dish' && ex ? str(ex.pitch) : '';
      c.allergens = x.type === 'dish' && ex ? str(ex.allergens) : '';
      c.serveTime = x.type === 'dish' && ex ? str(ex.serveTime) : '';
      c.prep = x.type !== 'pf' ? '' : (ic.prep === 'clean' || ic.prep === 'pf') ? ic.prep : (ex ? str(ex.prep) : '');
      c.ready = ex ? str(ex.ready) : '';
      // версия для «Ознакомился»: меняется, только если у карты уже был состав и он поменялся
      var changed = ex && (oldRowsOf[ex.id] || []).length > 0 && signature(ex, oldRowsOf[ex.id] || []) !== signature(c, newRowsOf[x.id] || []);
      c.revision = changed ? newId('rev') : (ex ? str(ex.revision) : '');
      c.changedAt = changed ? now : (ex ? str(ex.changedAt) : '');
      if (ex) cards[idx[ex.id]] = c; else cards.push(c);
    });
    db.set('cards', cards);
    db.set('rows', all);
    db.add('log', { time: now, user: user.name, cardId: '', cardName: str(data.source) || 'файл',
      action: 'Импорт техкарт', details: 'новых ' + st.created + ', обновлено ' + st.updated + ', в корзину ' + st.trashed + ', строк состава ' + st.rows + ', связок с ПФ ' + st.links + (st.relinked ? ', привязано строк ' + st.relinked + ' в ' + Object.keys(relinkCards).length + ' картах' : '') });
    return { ok: true, stats: st };
  }

  function setDeleted(db, user, id, del) {
    if (!canEdit(user)) return fail('forbidden', 'Нет прав');
    var cards = db.get('cards');
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].id === id) {
        cards[i].deleted = del ? nowIso() : '';
        cards[i].updatedAt = nowIso(); cards[i].updatedBy = user.name;
        db.set('cards', cards);
        db.add('log', { time: nowIso(), user: user.name, cardId: id, cardName: str(cards[i].name), action: del ? 'Удалена в корзину' : 'Восстановлена', details: '' });
        return { ok: true };
      }
    }
    return fail('not_found', 'Карта не найдена');
  }

  // Возвращает старый photoId, чтобы сервер убрал старый файл
  function setPhoto(db, user, id, photoId) {
    if (!canEdit(user)) return fail('forbidden', 'Нет прав');
    var cards = db.get('cards');
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].id === id) {
        var prev = str(cards[i].photoId);
        cards[i].photoId = photoId || '';
        cards[i].updatedAt = nowIso(); cards[i].updatedBy = user.name;
        db.set('cards', cards);
        db.add('log', { time: nowIso(), user: user.name, cardId: id, cardName: str(cards[i].name), action: photoId ? (prev ? 'Фото заменено' : 'Фото добавлено') : 'Фото удалено', details: '' });
        return { ok: true, oldPhotoId: prev };
      }
    }
    return fail('not_found', 'Карта не найдена');
  }

  function getLog(db, user) {
    if (!canEdit(user)) return fail('forbidden', 'Нет прав');
    return { log: db.get('log').slice(-400).reverse() };
  }
  function getViews(db, user) {
    if (user.role !== 'admin') return fail('forbidden', 'Только для шефа');
    return { views: db.get('views').slice(-3000).reverse() };
  }

  // Стартовое наполнение: блюда из меню, без состава
  function seedMenu(db) {
    var cards = db.get('cards');
    if (cards.length) return 0;
    var now = nowIso();
    MENU.forEach(function (m, i) {
      var halls = [];
      if (m[3].indexOf('O') >= 0) halls.push('Olly');
      if (m[3].indexOf('L') >= 0) halls.push('London Prime');
      cards.push({ id: 'm' + (i + 1), type: 'dish', name: m[1], section: m[2] === 'Х' ? 'Холодный цех' : 'Горячий цех',
        menuSection: m[0], halls: halls.join(','), yield: '', yieldUnit: 'г', tech: '', photoId: '', iikoCode: '',
        deleted: '', createdAt: now, updatedAt: now, updatedBy: 'меню' });
    });
    db.set('cards', cards);
    return MENU.length;
  }

  return {
    TABLES: TABLES, SHEET_NAMES: SHEET_NAMES, SECTIONS: SECTIONS, HALLS: HALLS, UNITS: UNITS, MENU: MENU, MENU_ORDER: MENU_ORDER,
    str: str, num: num, role: role, canEdit: canEdit, findUser: findUser, listUserNames: listUserNames, listUserRoles: listUserRoles, saveAct: saveAct, deleteAct: deleteAct, applyAct: applyAct, iikoReport: iikoReport, iikoMark: iikoMark, getShift: getShift, checkTask: checkTask, uncheckTask: uncheckTask, saveTasks: saveTasks, fillGuest: fillGuest, guestFromRows: guestFromRows, addPrep: addPrep, setPrep: setPrep, shiftOps: shiftOps, getTeam: getTeam, teamOps: teamOps, shiftOk_: shiftOk_, markOk_: markOk_, TEAMS: TEAMS, SHIFTS: SHIFTS, tasksAll: tasks_, isClean: isClean, listStaff: listStaff, saveStaff: saveStaff, importCards: importCards,
    acknowledge: acknowledge, index: index, service:service, card: card, save: save, setDeleted: setDeleted, setPhoto: setPhoto,
    getLog: getLog, getViews: getViews, seedMenu: seedMenu
  };
})();

// Общая логика для Apps Script и локального демо. Не зависит от DOM.
var OllyLab=(function(){
  var statuses=['Идея','В отработке','На дегустации','Утверждено','Архив'];
  var keys=['id','version','time','author','snapshot'];
  function install(){
    Core.TABLES.lab=keys;
    Core.SHEET_NAMES.lab='Отработки';
  }
  function fail(message){return {error:'lab',message:message};}
  function uuid(){return 't'+Date.now().toString(36)+Math.random().toString(36).slice(2,12);}
  function qty(v){
    var s=Core.str(v).replace(',','.');
    if(!s)return '';
    if(!/^\d{1,8}(\.\d{1,3})?$/.test(s))throw Error('Проверь количества. Допустимо до трёх знаков после запятой.');
    return Number(s);
  }
  function text(v){return Core.str(v);}
  function clean(d,history){
    var pf=d.type==='pf',s={name:text(d.name),type:pf?'pf':'dish',status:text(d.status),
      tech:text(d.tech),notes:text(d.notes),reference:text(d.reference),yield:qty(d.yield),
      yieldUnit:text(d.yieldUnit),section:text(d.section),menuSection:pf?'':text(d.menuSection),
      halls:pf?'':Core.HALLS.filter(function(h){return text(d.halls).split(',').indexOf(h)>=0;}).join(','),
      special:!pf&&d.special===true,photos:[],rows:[]};
    if(!s.name||statuses.indexOf(s.status)<0)throw Error('Укажи название и статус');
    if(Core.UNITS.indexOf(s.yieldUnit)<0)throw Error('Проверь единицу выхода');
    (d.photos||[]).forEach(function(id){
      if(!history.some(function(h){return h.data.photos.indexOf(id)>=0;}))throw Error('Фото не относится к этой отработке');
      s.photos.push(id);
    });
    (d.rows||[]).forEach(function(r){
      var row={name:text(r.name),gross:qty(r.gross),net:qty(r.net),unit:text(r.unit),note:text(r.note),refCardId:text(r.refCardId)};
      if(!row.name&&!row.refCardId&&row.gross===''&&row.net===''&&!row.note)return;
      if(!row.name||Core.UNITS.indexOf(row.unit)<0)throw Error('Проверь название и единицу ингредиента');
      s.rows.push(row);
    });
    return s;
  }
  function publish(db,user,id,s){
    if(s.status!=='Утверждено')return fail('Сначала утверди версию');
    if(!s.tech||!(s.yield>0)||!s.rows.length||Core.SECTIONS.indexOf(s.section)<0)
      return fail('Для ТТК нужны цех, выход, состав и технология');
    if(s.type==='dish'&&(!s.menuSection||!s.halls))return fail('Укажи раздел меню и зал');
    var cards=db.get('cards'), cardId='lab_'+id;
    if(cards.some(function(c){return c.id===cardId;}))return {id:cardId,existing:true};
    for(var i=0;i<s.rows.length;i++){
      var r=s.rows[i];
      if(!(r.gross>0||r.net>0))return fail('Укажи количество для «'+r.name+'»');
      if(r.refCardId&&!cards.some(function(c){return c.id===r.refCardId&&c.type==='pf'&&!c.deleted&&c.name===r.name;}))
        return fail('ПФ изменился или удалён. Выбери его заново.');
    }
    // Core.save только формирует карту в памяти. Запись в рабочие листы — только добавление.
    var staged={},log,adapter={
      get:function(k){return k==='cards'?cards.slice():db.get(k);},
      set:function(k,v){staged[k]=v;},
      add:function(k,v){if(k==='log')log=v;}
    };
    var res=Core.save(adapter,user,{card:{name:s.name,type:s.type,section:s.section,menuSection:s.menuSection,
      halls:s.halls,special:s.special,hideService:true,yield:s.yield,yieldUnit:s.yieldUnit,tech:s.tech},rows:s.rows});
    if(res.error)return res;
    var card=staged.cards.filter(function(x){return x.id===res.id;})[0];
    var rows=staged.rows.filter(function(x){return x.cardId===res.id;});
    if(!card||rows.length!==s.rows.length||!log)return fail('Несовместимая версия Core.save');
    card.id=cardId;
    var prior=db.get('rows').filter(function(x){return x.cardId===cardId;});
    for(var n=0;n<rows.length;n++){
      var item=rows[n];item.id=cardId+'_'+n;item.cardId=cardId;
      var prev=prior.filter(function(x){return x.id===item.id;})[0];
      if(prev){
        if(['pos','name','unit','gross','net','refCardId','note'].some(function(k){return text(prev[k])!==text(item[k]);}))
          return fail('Частичная запись состава. Проверь лист «Состав».');
      }else db.add('rows',item);
    }
    db.add('cards',card);
    log.cardId=cardId;log.details='Из отработки · '+log.details;
    db.add('log',log);
    return {id:cardId};
  }
  function handle(db,user,action,p,media){
    if(!Core.canEdit(user))return {error:'forbidden',message:'Только для шефа и су-шефа'};
    install();
    p=p||{};
    var all=db.get('lab'),id=text(p.id);
    var cards=db.get('cards'),done=Object.create(null);
    cards.forEach(function(c){done[c.id]=true;});
    if(action==='labList'){
      var map=Object.create(null);
      all.forEach(function(x){
        var d=JSON.parse(x.snapshot);
        map[x.id]={id:x.id,version:Number(x.version),time:x.time,author:x.author,name:d.name,status:d.status,type:d.type,created:!!done['lab_'+x.id]};
      });
      return {items:Object.keys(map).map(function(k){return map[k];}).sort(function(a,b){return String(b.time).localeCompare(String(a.time));})};
    }
    var history=all.filter(function(x){return x.id===id;}).map(function(x){
      return {version:Number(x.version),time:x.time,author:x.author,data:JSON.parse(x.snapshot)};
    }).sort(function(a,b){return a.version-b.version;});
    if(id&&!history.length)return fail('Отработка не найдена');
    var latest=history[history.length-1],created=!!done['lab_'+id];
    if(action==='labRead')return {history:history,created:created,refs:cards.filter(function(c){return c.type==='pf'&&!c.deleted;}).map(function(c){return {id:c.id,name:c.name};})};
    if(action==='labPhoto'){
      if(!history.some(function(v){return v.data.photos.indexOf(p.photo)>=0;}))return fail('Фото недоступно');
      return {data:media.read(p.photo)};
    }
    if(created)return action==='labPublish'?{id:'lab_'+id,existing:true}:fail('ТТК уже создана');
    if(Number(p.version)!==(latest?latest.version:0))return fail('Уже есть новая версия. Скопируй правки и открой отработку заново.');
    if(action==='labPublish'&&latest)return publish(db,user,id,latest.data);
    if(action!=='labSave')return fail('Неизвестная операция');
    var s;
    try{s=clean(p.data,history);}catch(e){return fail(e.message);}
    if(id&&db.get('rows').some(function(r){return r.cardId==='lab_'+id;}))return fail('Заверши прерванное создание ТТК для текущей версии.');
    var images=p.images||[];
    if(!Array.isArray(images)||s.photos.length+images.length>4||images.some(function(v){return typeof v!=='string'||v.length>2800000||!/^data:image\/jpeg;base64,\/9j\//.test(v);}))return fail('До четырёх фото JPEG по 2 МБ');
    if(JSON.stringify(s).length>44000)return fail('Слишком длинная запись');
    if(!id)id=uuid();
    images.forEach(function(v){s.photos.push(media.save(v,id));});
    var v={id:id,version:Number(p.version)+1,time:new Date().toISOString(),author:user.name,snapshot:JSON.stringify(s)};
    db.add('lab',v);
    return {id:id,version:v.version};
  }
  return {handle:handle,statuses:statuses,install:install};
})();

// Вызов из handleApi_ после проверки токена. Доступ к черновым фото только через сервер.
function ollyLabApi_(db,user,action,payload){
  if(!Core.canEdit(user))return {error:'forbidden',message:'Нет прав'};
  function run(){
    OllyLab.install();
    var ss=SpreadsheetApp.getActiveSpreadsheet(),sh=ss.getSheetByName(Core.SHEET_NAMES.lab);
    if(sh&&sh.getRange(1,1,1,5).getValues()[0].join('|')!==Core.TABLES.lab.join('|'))
      return {error:'schema',message:'Лист «Отработки» уже занят. Проверь заголовки.'};
    return OllyLab.handle(db,user,action,payload,{
      save:function(data,id){
        var props=PropertiesService.getScriptProperties(),fid=props.getProperty('OLLY_LAB_FOLDER');
        var folder=fid?DriveApp.getFolderById(fid):DriveApp.createFolder('Olly plus — фото отработок');
        if(!fid)props.setProperty('OLLY_LAB_FOLDER',folder.getId());
        var blob=Utilities.newBlob(Utilities.base64Decode(data.split(',')[1]),'image/jpeg',id+'_'+Utilities.getUuid()+'.jpg');
        return folder.createFile(blob).getId();
      },
      read:function(id){
        var file=DriveApp.getFileById(id),parents=file.getParents(),folder=PropertiesService.getScriptProperties().getProperty('OLLY_LAB_FOLDER');
        if(!parents.hasNext()||parents.next().getId()!==folder||file.getMimeType()!=='image/jpeg')throw Error('Фото недоступно');
        return 'data:image/jpeg;base64,'+Utilities.base64Encode(file.getBlob().getBytes());
      }
    });
  }
  return action==='labPhoto'?run():withLock_(run);
}
