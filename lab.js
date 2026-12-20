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
