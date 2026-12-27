/* ---------- ГРАФИК И ТАБЕЛЬ ПОВАРОВ ----------
 * Экран #/team: две вкладки — «График» (кто когда работает) и «Табель» (что отработано).
 * Табель сам заполняется из графика: смена → «+», 7:00-00:00 → «++», выходной → «−».
 * Шеф и су-шефы правят клетки, повар видит график кухни и только свои дни в табеле,
 * бухгалтер видит всё и выгружает Excel. Деньги не считаем — только штрафы фиксируем.
 */
(function(){
var css = `
.tm-tabs{margin-bottom:12px}
.tm-nav{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:2px 0 10px}
.tm-nav b{font-size:16px}
.tm-tools{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px}
.tm-tools .btn{flex:1;min-width:140px}
.tm-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -16px;padding:0 16px 6px;scrollbar-width:none}
.tm-wrap::-webkit-scrollbar{display:none}
.tm{border-collapse:separate;border-spacing:3px;font-size:12px}
.tm th,.tm td{padding:0;text-align:center}
.tm .nm{position:sticky;left:0;z-index:2;background:var(--bg,#000);box-shadow:-19px 0 0 var(--bg,#000),4px 0 0 var(--bg,#000);text-align:left;min-width:112px;max-width:112px;padding:0 6px 0 0}
.tm .nm button{all:unset;display:block;width:100%;cursor:pointer}
.tm .nm b{display:block;font-size:13px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ink,#fff)}
.tm .nm small{display:block;font-size:11px;color:var(--ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tm .grp td{text-align:left;font-size:11px;font-weight:650;color:var(--ink-soft);text-transform:uppercase;letter-spacing:.08em;padding:10px 0 2px}.tm .grp span{position:sticky;left:0;display:inline-block}
.tm .dh{min-width:44px;font-size:11px;color:var(--ink-soft);line-height:1.15;padding-bottom:3px}
.tm .dh b{display:block;font-size:14px;color:var(--ink,#fff)}
.tm .dh.we{color:#ff9f6e}.tm .dh.td b{color:var(--accent)}
.tm .c{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:44px;height:40px;border-radius:11px;background:var(--card);font-weight:650;font-size:12px;color:var(--ink,#fff);cursor:pointer;line-height:1.05}
.tm .c:disabled{cursor:default}
.tm .c.td{box-shadow:inset 0 0 0 1.5px var(--accent)}
.tm .c.s1{background:rgba(255,196,84,.18);color:#ffd27a}
.tm .c.s2{background:rgba(120,150,255,.2);color:#aebdff}
.tm .c.s3{background:rgba(70,200,170,.18);color:#7fe0c6}
.tm .c.s4{background:rgba(170,120,255,.2);color:#d1b3ff}
.tm .c.s5{background:rgba(255,129,46,.26);color:#ffb27a}
.tm .c.off{background:transparent;color:var(--ink-soft);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);font-weight:500}
.tm .c.m-p{background:rgba(52,199,89,.16);color:#5fe08a;font-size:16px}
.tm .c.m-pp{background:rgba(255,129,46,.28);color:#ffb27a;font-size:14px}
.tm .c.m-n{color:var(--ink-soft);background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);font-size:16px;font-weight:500}
.tm .c.m-f{background:rgba(120,150,255,.2);color:#aebdff}
.tm .c.auto{opacity:.55}
.tm .c.td.auto{opacity:.8}
.tm .tot{min-width:46px;font-size:15px;font-weight:750;color:var(--ink,#fff)}
.tm .tot small{display:block;font-size:10px;font-weight:600;color:#ff8a80}
.tm-half{font-size:12px;color:var(--ink-soft);font-weight:600;margin:14px 0 2px;text-transform:uppercase;letter-spacing:.08em}
.tm-legend{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12px;color:var(--ink-soft);margin:12px 0 4px}
.tm-legend span{display:inline-flex;align-items:center;gap:5px}
.tm-legend i{display:inline-block;width:12px;height:12px;border-radius:4px}
.tm-chips{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.tm-chips button{flex:1 0 30%;min-height:48px;border-radius:14px;border:none;background:var(--card2);color:var(--ink,#fff);font:inherit;font-weight:650;font-size:15px;cursor:pointer}
.tm-chips button.sel{background:var(--accent);color:#111}
.tm-chips button small{display:block;font-size:11px;font-weight:500;opacity:.7}
.tm-fine{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.07);font-size:14px}
.tm-fine b{white-space:nowrap}.tm-fine small{display:block;color:var(--ink-soft);font-size:12px}
.tm-fine button{border:none;background:none;color:var(--warn);font-size:18px;cursor:pointer}
.tm-entry{display:flex;align-items:center;gap:12px;width:100%;margin:0 0 14px;padding:14px 16px;border:none;border-radius:18px;background:var(--card);color:var(--ink,#fff);font:inherit;text-align:left;cursor:pointer}
.tm-entry b{display:block;font-size:16px}.tm-entry small{display:block;color:var(--ink-soft);font-size:13px;margin-top:2px}
.tm-entry .tm-today{margin-left:auto;font-weight:700;color:var(--accent);white-space:nowrap}
`;
var st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);

var WD=['вс','пн','вт','ср','чт','пт','сб'];
var MON=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
var MON_G=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
function pd(s){ var p=s.split('-'); return new Date(+p[0],+p[1]-1,+p[2]); }
function ds(d){ return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }
function add(s,n){ var d=pd(s); d.setDate(d.getDate()+n); return ds(d); }
function today(){ return ds(new Date()); }
function monday(s){ var d=pd(s), w=(d.getDay()+6)%7; d.setDate(d.getDate()-w); return ds(d); }
function monthEnd(m){ var p=m.split('-'); return ds(new Date(+p[0],+p[1],0)); }
function days(from,to){ var a=[]; for(var d=from; d<=to; d=add(d,1)) a.push(d); return a; }
function isMgr(){ return canEdit(); }
function canSee(){ return onShiftRole() || isBooks(); }

// смена → короткая подпись и цвет
function shortShift(s){ if(!s) return ''; if(s==='вых') return 'вых'; var m=/^(\d+):(\d+)-(\d+):(\d+)$/.exec(s); if(!m) return s; return (+m[1])+(m[2]!=='00'?':'+m[2]:'')+'–'+m[3]+(m[4]!=='00'?':'+m[4]:''); }
function isDouble(s){ var m=/^(\d+):\d+-(\d+):\d+$/.exec(s||''); return !!m && +m[1]<=8 && (m[2]==='00'||+m[2]>=23||+m[2]<=4); }
function shiftCls(s){
  if(!s) return ''; if(s==='вых') return 'off'; if(isDouble(s)) return 's5';
  var h=+(s.split(':')[0]); return h>=20?'s4':h<=8?'s1':h>=12?'s2':'s3';
}
// отметка табеля: своя или по графику
function markOf(t,u,d){
  var k=u+'|'+d, m=t.marks[k];
  if(m!==undefined) return {v:m, auto:false};
  if(d>today()) return {v:'', auto:true};
  var s=t.sched[k];
  if(!s) return {v:'', auto:true};
  return {v: s==='вых'?'-':isDouble(s)?'++':'+', auto:true};
}
function markVal(v){ return v==='+'?1:v==='++'?2:v==='-'||v===''?0:(Number(v)||0); }
function markCls(v){ return v==='+'?'m-p':v==='++'?'m-pp':v==='-'?'m-n':v?'m-f':''; }
function markTxt(v){ return v==='-'?'−':v&&v!=='+'&&v!=='++'?String(v).replace('.',','):v; }
function fmt(n){ return String(Math.round(n*100)/100).replace('.',','); }

// ---------- данные и очередь правок (как в «Смене»: экран сразу, сервер пачкой) ----------
var tQ=[], tBusy=false, tSeq=0;
function T(){ if(!state.team) state.team={tab:'sched', anchor:monday(today()), month:today().slice(0,7), data:null, key:''}; return state.team; }
function period(){ var t=T(); return t.tab==='sched' ? {from:t.anchor, to:add(t.anchor,13)} : {from:t.month+'-01', to:monthEnd(t.month)}; }
function load(){
  var t=T(), p=period(), key=p.from+'|'+p.to;
  if(t.data && t.key===key) return true;
  if(t.loadingKey===key) return false;
  t.loadingKey=key;
  api('getTeam',p).then(function(r){ t.loadingKey=''; if(period().from!==p.from) return; t.data=r; t.key=key; if(route().view==='team') renderTeam(); })
    .catch(function(e){ t.loadingKey=''; toast(e.message); });
  return false;
}
function op(o){ tQ.push(o); tSeq++; flush(); }
function flush(tries){
  if(tBusy||!tQ.length) return;
  tBusy=true; var ops=tQ.splice(0,tQ.length), p=period(), seq=tSeq;
  api('teamOps',{from:p.from,to:p.to,ops:ops}).then(function(r){
    tBusy=false;
    if(r.errors&&r.errors.length) toast(r.errors[0]);
    if(tQ.length){ flush(); return; }
    var t=T(); if(seq===tSeq && period().from===p.from && r.crew){ t.data=r; t.key=p.from+'|'+p.to; if(route().view==='team') renderTeam(); }
  }).catch(function(e){
    tBusy=false; tries=(tries||0)+1;
    if(tries<4 && e && e.message!=='auth'){ tQ=ops.concat(tQ); setTimeout(function(){ flush(tries); },1500*tries); return; }
    toast(e&&e.message||'Нет связи'); T().data=null; if(route().view==='team') renderTeam();
  });
}
function setSched(u,d,s){ var t=T().data; if(s) t.sched[u+'|'+d]=s; else delete t.sched[u+'|'+d]; op({a:'sched',date:d,user:u,shift:s}); }
function setMark(u,d,m){ var t=T().data; if(m!=='') t.marks[u+'|'+d]=m; else delete t.marks[u+'|'+d]; op({a:'mark',date:d,user:u,mark:m}); }

// ---------- экран ----------
function grpRows(crew, cols, cell){
  var h='', g='';
  crew.forEach(function(u){
    if(u.team!==g){ g=u.team; h+='<tr class="grp"><td colspan="'+(cols+2)+'"><span>'+esc({'Шеф':'Шеф','Су-шеф':'Су-шефы','ГЦ':'Горячий цех','ХЦ':'Холодный цех','Помощник':'Помощники'}[g]||g)+'</span></td></tr>'; }
    h+=cell(u);
  });
  return h;
}
function headRow(list, extra){
  var td=today();
  return '<tr><th class="nm"></th>'+list.map(function(d){ var w=pd(d).getDay();
    return '<th class="dh'+(w===0||w===6?' we':'')+(d===td?' td':'')+'"><b>'+pd(d).getDate()+'</b>'+WD[w]+'</th>'; }).join('')+(extra||'')+'</tr>';
}
function nameCell(u, act){
  return '<td class="nm"><button'+(act?' data-tm="'+act+'" data-u="'+esc(u.name)+'"':' disabled')+'><b>'+esc(u.name)+'</b><small>'+esc(u.post||u.team)+'</small></button></td>';
}
function renderTeam(){
  if(!canSee()){ go('#/'); return; }
  var t=T(), mgr=isMgr(), books=isBooks();
  if(books && t.tab==='sched' && !t._booksInit){ t._booksInit=1; t.tab='tabel'; }
  var html=header({back:true, title:'График и табель'})+'<main>';
  html+='<div class="seg tm-tabs"><button class="'+(t.tab==='sched'?'sel':'')+'" data-tm="tab" data-v="sched">График</button><button class="'+(t.tab==='tabel'?'sel':'')+'" data-tm="tab" data-v="tabel">Табель</button></div>';
  var p=period();
  if(t.tab==='sched'){
    var a=pd(p.from), b=pd(p.to);
    html+='<div class="tm-nav"><button class="chip" data-tm="prev" aria-label="Раньше">'+ic('back')+'</button><b>'+a.getDate()+' '+MON_G[a.getMonth()]+' – '+b.getDate()+' '+MON_G[b.getMonth()]+'</b><button class="chip" data-tm="next" aria-label="Позже">'+ic('chev')+'</button></div>';
  }else{
    var mp=t.month.split('-');
    html+='<div class="tm-nav"><button class="chip" data-tm="prev" aria-label="Раньше">'+ic('back')+'</button><b>'+MON[+mp[1]-1]+' '+mp[0]+'</b><button class="chip" data-tm="next" aria-label="Позже">'+ic('chev')+'</button></div>';
  }
  if(!load()){ $('root').innerHTML=html+'<div class="loading">Загрузка…</div></main>'; bind(); return; }
  var D=t.data, td=today();
  if(t.tab==='sched'){
    if(mgr) html+='<div class="tm-tools"><button class="btn ghost small" data-tm="copy">Скопировать прошлые 2 недели</button></div>';
    var list=days(p.from,p.to);
    html+='<div class="tm-wrap"><table class="tm">'+headRow(list)+grpRows(D.crew, list.length, function(u){
      return '<tr>'+nameCell(u, mgr?'row':'')+list.map(function(d){ var s=D.sched[u.name+'|'+d]||'';
        return '<td><button class="c '+shiftCls(s)+(d===td?' td':'')+'"'+(mgr?' data-tm="cell" data-u="'+esc(u.name)+'" data-d="'+d+'"':' disabled')+'>'+esc(shortShift(s))+'</button></td>'; }).join('')+'</tr>';
    })+'</table></div>';
    if(!D.crew.length) html+=emptyBox('В графике пока никого','Шеф и су-шефы и повара из «Сотрудников» попадают сюда сами');
    html+='<div class="tm-legend"><span><i style="background:rgba(255,196,84,.5)"></i>утро</span><span><i style="background:rgba(70,200,170,.5)"></i>день</span><span><i style="background:rgba(120,150,255,.55)"></i>вечер</span><span><i style="background:rgba(170,120,255,.55)"></i>ночь</span><span><i style="background:rgba(255,129,46,.6)"></i>двойная 7–00</span></div>';
    if(mgr) html+='<div class="edit-info">Нажми на клетку — выбери смену. Нажми на имя — заполни по циклу (4/2, 5/2, 2/2).</div>';
  }else{
    var all=days(p.from,p.to), h1=all.slice(0,15), h2=all.slice(15);
    var crew=D.all?D.crew:D.crew.filter(function(u){ return u.name===me().name; });
    var fines={}; (D.fines||[]).forEach(function(f){ fines[f.user]=(fines[f.user]||0)+Number(f.amount||0); });
    var totals={}; crew.forEach(function(u){ totals[u.name]=all.reduce(function(s,d){ return s+markVal(markOf(D,u.name,d).v); },0); });
    var half=function(list,last){
      return '<div class="tm-wrap"><table class="tm">'+headRow(list, last?'<th class="dh"><b>Дни</b>итог</th>':'')+grpRows(crew, list.length+(last?1:0), function(u){
        return '<tr>'+nameCell(u, D.all?'person':'')+list.map(function(d){ var m=markOf(D,u.name,d), ed=mgr&&d<=td;
          return '<td><button class="c '+markCls(m.v)+(m.auto&&m.v?' auto':'')+(d===td?' td':'')+'"'+(ed?' data-tm="mark" data-u="'+esc(u.name)+'" data-d="'+d+'"':' disabled')+'>'+esc(markTxt(m.v))+'</button></td>'; }).join('')+
          (last?'<td class="tot">'+fmt(totals[u.name])+(fines[u.name]?'<small>−'+fines[u.name].toLocaleString('ru-RU')+'</small>':'')+'</td>':'')+'</tr>';
      })+'</table></div>';
    };
    if(!D.all && crew.length) html+='<div class="ck-prog">Отработано за месяц: <b>'+fmt(totals[me().name]||0)+' '+plural(Math.round(totals[me().name]||0),'смена','смены','смен')+'</b></div>';
    html+='<div class="tm-half">1 – 15</div>'+half(h1,false)+'<div class="tm-half">16 – '+all.length+'</div>'+half(h2,true);
    if(!crew.length) html+=emptyBox('Тебя нет в табеле','Попроси шефа добавить тебя в график');
    html+='<div class="tm-legend"><span><b style="color:#5fe08a">+</b> смена</span><span><b style="color:#ffb27a">++</b> двойная</span><span><b>−</b> не работал</span><span><b style="color:#aebdff">0,5</b> часть смены</span><span style="opacity:.6">бледные — по графику, ещё не подтверждены</span></div>';
    if(mgr) html+='<div class="edit-info">Табель сам ставит «+» по графику. Поправь, если было иначе: нажми на клетку. Нажми на имя — штрафы.</div>';
    if(D.all) html+='<button class="btn primary" data-tm="xlsx" style="width:100%;margin-top:14px">'+ic('log')+'Выгрузить табель в Excel</button>';
  }
  $('root').innerHTML=html+'</main>';
  bind();
  var w=document.querySelector('.tm-wrap'), c=w&&w.querySelector('.c.td');
  if(c && t.tab==='sched') w.scrollLeft=Math.max(0,c.parentNode.offsetLeft-150);
}
function bind(){
  document.querySelectorAll('[data-tm]').forEach(function(b){ b.onclick=function(){
    var t=T(), a=b.getAttribute('data-tm'), u=b.getAttribute('data-u'), d=b.getAttribute('data-d');
    if(a==='tab'){ t.tab=b.getAttribute('data-v'); renderTeam(); }
    else if(a==='prev'||a==='next'){ var n=a==='prev'?-1:1;
      if(t.tab==='sched') t.anchor=add(t.anchor,14*n);
      else { var p=t.month.split('-'), dd=new Date(+p[0],+p[1]-1+n,1); t.month=ds(dd).slice(0,7); }
      renderTeam(); }
    else if(a==='cell') shiftSheet(u,d);
    else if(a==='row') cycleSheet(u);
    else if(a==='mark') markSheet(u,d);
    else if(a==='person') personSheet(u);
    else if(a==='copy') copyPrev();
    else if(a==='xlsx') exportXlsx();
  }; });
}

// ---------- шторки ----------
function shiftSheet(u,d){
  var D=T().data, cur=D.sched[u+'|'+d]||'', dt=pd(d);
  var opts=(D.shifts||[]).concat(['вых']);
  sheet('<h2>'+esc(u)+'</h2><div class="sub2">'+WD[dt.getDay()]+', '+dt.getDate()+' '+MON_G[dt.getMonth()]+'</div>'+
    '<div class="tm-chips">'+opts.map(function(s){ return '<button data-s="'+esc(s)+'" class="'+(s===cur?'sel':'')+'">'+esc(s==='вых'?'Выходной':shortShift(s))+(isDouble(s)?'<small>двойная</small>':'')+'</button>'; }).join('')+'</div>'+
    '<div class="field"><label>Своё время</label><div class="two"><input class="inp" id="tm_own" placeholder="Например, 9:00-21:00" value="'+esc(cur&&opts.indexOf(cur)<0?cur:'')+'"><button class="btn ghost" id="tm_ownOk" style="flex:0 0 auto">OK</button></div></div>'+
    '<div class="actions"><button class="btn ghost" data-x>Закрыть</button>'+(cur?'<button class="btn danger" id="tm_clr">Очистить</button>':'')+'</div>', function(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelectorAll('[data-s]').forEach(function(x){ x.onclick=function(){ closeSheet(); setSched(u,d,x.getAttribute('data-s')); renderTeam(); }; });
    ov.querySelector('#tm_ownOk').onclick=function(){ var v=Core.shiftOk_(ov.querySelector('#tm_own').value); if(!v){ toast('Пиши так: 9:00-21:00'); return; } closeSheet(); setSched(u,d,v); renderTeam(); };
    var c=ov.querySelector('#tm_clr'); if(c) c.onclick=function(){ closeSheet(); setSched(u,d,''); renderTeam(); };
  });
}
function cycleSheet(u){
  var D=T().data, me_=D.crew.filter(function(x){return x.name===u;})[0]||{}, f={shift:(D.shifts||[])[0], on:me_.team==='ХЦ'?4:5, off:2, from:T().anchor, weeks:4};
  function body(){
    return '<h2>'+esc(u)+'</h2><div class="sub2">Заполнить график по циклу</div>'+
      '<div class="field"><label>Смена</label><div class="tm-chips">'+(D.shifts||[]).map(function(s){ return '<button data-s="'+esc(s)+'" class="'+(s===f.shift?'sel':'')+'">'+esc(shortShift(s))+'</button>'; }).join('')+'</div></div>'+
      '<div class="field"><label>Цикл</label><div class="tm-chips">'+[[5,2],[4,2],[2,2],[6,1]].map(function(c){ return '<button data-c="'+c[0]+'/'+c[1]+'" class="'+(f.on===c[0]&&f.off===c[1]?'sel':'')+'">'+c[0]+'/'+c[1]+'</button>'; }).join('')+'</div></div>'+
      '<div class="field"><label>Первый рабочий день цикла</label><input class="inp" type="date" id="tm_from" value="'+f.from+'"></div>'+
      '<div class="field"><label>На сколько недель</label><div class="tm-chips">'+[2,4,8].map(function(w){ return '<button data-w="'+w+'" class="'+(f.weeks===w?'sel':'')+'">'+w+' нед.</button>'; }).join('')+'</div></div>'+
      '<div class="field-hint">Уже заполненные дни в этом периоде перезапишутся.</div>'+
      '<div class="actions"><button class="btn ghost" data-x>Отмена</button><button class="btn primary" id="tm_go">Заполнить</button></div>';
  }
  function bindS(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelectorAll('[data-s]').forEach(function(x){ x.onclick=function(){ f.shift=x.getAttribute('data-s'); redraw(ov); }; });
    ov.querySelectorAll('[data-c]').forEach(function(x){ x.onclick=function(){ var c=x.getAttribute('data-c').split('/'); f.on=+c[0]; f.off=+c[1]; redraw(ov); }; });
    ov.querySelectorAll('[data-w]').forEach(function(x){ x.onclick=function(){ f.weeks=+x.getAttribute('data-w'); redraw(ov); }; });
    ov.querySelector('#tm_from').onchange=function(){ if(this.value) f.from=this.value; };
    ov.querySelector('#tm_go').onclick=function(){
      closeSheet(); var n=f.weeks*7, L=f.on+f.off, D2=T().data;
      for(var i=0;i<n;i++){ var d=add(f.from,i), s=(i%L)<f.on?f.shift:'вых'; D2.sched[u+'|'+d]=s; tQ.push({a:'sched',date:d,user:u,shift:s}); }
      tSeq++; flush(); renderTeam(); toast('График '+esc(u)+': '+f.on+'/'+f.off+' на '+f.weeks+' нед.');
    };
  }
  function redraw(ov){ ov.querySelector('.sheet').innerHTML=body(); bindS(ov); }
  sheet(body(), bindS);
}
function copyPrev(){
  var t=T(), p=period(), from=add(p.from,-14), to=add(p.from,-1);
  toast('Копирую…');
  api('getTeam',{from:from,to:to}).then(function(r){
    var D=t.data, n=0;
    D.crew.forEach(function(u){ for(var i=0;i<14;i++){ var src=r.sched[u.name+'|'+add(from,i)], d=add(p.from,i);
      if(src && !D.sched[u.name+'|'+d]){ D.sched[u.name+'|'+d]=src; tQ.push({a:'sched',date:d,user:u.name,shift:src}); n++; } } });
    if(n){ tSeq++; flush(); renderTeam(); toast('Скопировано смен: '+n+' (заполненные дни не трогал)'); } else toast('Нечего копировать: прошлые 2 недели пустые или всё уже заполнено');
  }).catch(function(e){ toast(e.message); });
}
function markSheet(u,d){
  var D=T().data, m=markOf(D,u,d), dt=pd(d), s=D.sched[u+'|'+d];
  var opts=[['+','Смена'],['++','Двойная'],['-','Не работал'],['0.5','0,5'],['0.7','0,7'],['1.5','1,5']];
  sheet('<h2>'+esc(u)+'</h2><div class="sub2">'+WD[dt.getDay()]+', '+dt.getDate()+' '+MON_G[dt.getMonth()]+(s?' · по графику '+esc(s==='вых'?'выходной':s):' · в графике пусто')+'</div>'+
    '<div class="tm-chips">'+opts.map(function(o){ return '<button data-mk="'+o[0]+'" class="'+(!m.auto&&m.v===o[0]?'sel':'')+'">'+esc(o[0]==='-'?'−':o[0].replace('.',','))+'<small>'+o[1]+'</small></button>'; }).join('')+'</div>'+
    '<div class="field"><label>Другая доля смены</label><div class="two"><input class="inp" id="tm_part" inputmode="decimal" placeholder="Например, 0,3"><button class="btn ghost" id="tm_partOk" style="flex:0 0 auto">OK</button></div></div>'+
    '<div class="actions"><button class="btn ghost" data-x>Закрыть</button>'+(!m.auto?'<button class="btn ghost" id="tm_auto">Как по графику</button>':'')+'</div>', function(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelectorAll('.tm-chips [data-mk]').forEach(function(x){ x.onclick=function(e){ e.stopPropagation(); closeSheet(); setMark(u,d,x.getAttribute('data-mk')); renderTeam(); }; });
    ov.querySelector('#tm_partOk').onclick=function(){ var v=Core.markOk_(ov.querySelector('#tm_part').value); if(!v||v==='+'||v==='++'||v==='-'){ toast('Впиши долю: 0,3 / 0,5 / 1,5'); return; } closeSheet(); setMark(u,d,v); renderTeam(); };
    var a=ov.querySelector('#tm_auto'); if(a) a.onclick=function(){ closeSheet(); setMark(u,d,''); renderTeam(); };
  });
}
function personSheet(u){
  var t=T(), D=t.data, p=period(), mgr=isMgr();
  var list=(D.fines||[]).filter(function(f){ return f.user===u; });
  var total=days(p.from,p.to).reduce(function(s,d){ return s+markVal(markOf(D,u,d).v); },0);
  var sum=list.reduce(function(s,f){ return s+Number(f.amount||0); },0);
  sheet('<h2>'+esc(u)+'</h2><div class="sub2">'+MON[pd(p.from).getMonth()]+': отработано <b>'+fmt(total)+'</b>'+(sum?' · штрафы <b>'+sum.toLocaleString('ru-RU')+' ₸</b>':'')+'</div>'+
    '<div class="sec-title"><span>Штрафы</span><span>'+list.length+'</span></div>'+
    (list.length?list.map(function(f){ return '<div class="tm-fine"><span>'+esc(f.reason||'без причины')+'<small>'+pd(f.date).getDate()+' '+MON_G[pd(f.date).getMonth()]+(f.by?' · '+esc(f.by):'')+'</small></span><b>'+Number(f.amount).toLocaleString('ru-RU')+' ₸'+(mgr?' <button data-rf="'+esc(f.id)+'" aria-label="Убрать">×</button>':'')+'</b></div>'; }).join(''):'<div class="field-hint">Штрафов нет</div>')+
    (mgr?'<div class="field" style="margin-top:14px"><label>Новый штраф</label><div class="two"><input class="inp" id="tm_am" inputmode="numeric" placeholder="Сумма, ₸"><input class="inp" id="tm_rs" placeholder="За что"></div></div>':'')+
    '<div class="actions"><button class="btn ghost" data-x>Закрыть</button>'+(mgr?'<button class="btn primary" id="tm_fine">Записать штраф</button>':'')+'</div>', function(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelectorAll('[data-rf]').forEach(function(x){ x.onclick=function(){ var id=x.getAttribute('data-rf'); D.fines=D.fines.filter(function(f){return f.id!==id;}); op({a:'unfine',id:id}); closeSheet(); renderTeam(); personSheet(u); }; });
    var b=ov.querySelector('#tm_fine'); if(b) b.onclick=function(){
      var am=Number(ov.querySelector('#tm_am').value.replace(/\s/g,'').replace(',','.')), rs=ov.querySelector('#tm_rs').value.trim();
      if(!(am>0)){ toast('Впиши сумму'); return; }
      var d=today()<=p.to&&today()>=p.from?today():p.to;
      D.fines.push({id:'tmp'+Date.now(),date:d,user:u,amount:am,reason:rs,by:me().name}); op({a:'fine',date:d,user:u,amount:am,reason:rs});
      closeSheet(); renderTeam(); toast('Штраф записан');
    };
  });
}

// ---------- Excel: свой маленький xlsx без библиотек ----------
function xesc(s){ return String(s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function col(i){ var s=''; i++; while(i>0){ var m=(i-1)%26; s=String.fromCharCode(65+m)+s; i=Math.floor((i-1)/26); } return s; }
// ячейка: строка / число / {f:формула, s:стиль}
function sheetXml(rows, widths, freeze){
  var x='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
  if(freeze) x+='<sheetViews><sheetView workbookViewId="0"><pane xSplit="'+freeze[0]+'" ySplit="'+freeze[1]+'" topLeftCell="'+col(freeze[0])+(freeze[1]+1)+'" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>';
  x+='<cols>'+widths.map(function(w,i){ return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>'; }).join('')+'</cols><sheetData>';
  rows.forEach(function(r,ri){
    if(!r) return;
    x+='<row r="'+(ri+1)+'"'+(r.h?' ht="'+r.h+'" customHeight="1"':'')+'>';
    (r.c||[]).forEach(function(c,ci){
      if(c==null||c==='') return;
      var ref=col(ci)+(ri+1), s=typeof c==='object'&&c.s!=null?' s="'+c.s+'"':'';
      var v=typeof c==='object'?c.v:c;
      if(typeof c==='object'&&c.f) x+='<c r="'+ref+'"'+s+'><f>'+xesc(c.f)+'</f></c>';
      else if(typeof v==='number') x+='<c r="'+ref+'"'+s+'><v>'+v+'</v></c>';
      else if(v===''||v==null) x+='<c r="'+ref+'"'+s+'/>';
      else x+='<c r="'+ref+'"'+s+' t="inlineStr"><is><t xml:space="preserve">'+xesc(v)+'</t></is></c>';
    });
    x+='</row>';
  });
  return x+'</sheetData><pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/></worksheet>';
}
var STYLES='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
  '<fonts count="5"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><sz val="10"/><color rgb="FF8C8C8C"/><name val="Arial"/></font><font><b/><sz val="14"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFC0392B"/><name val="Arial"/></font></fonts>'+
  '<fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
  '<fill><patternFill patternType="solid"><fgColor rgb="FFE7E6E6"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFD9B8"/></patternFill></fill>'+
  '<fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFCE4D6"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill></fills>'+
  '<borders count="2"><border/><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom></border></borders>'+
  '<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="12">'+
  '<xf fontId="0"/>'+                                                                                        // 0
  '<xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+ // 1 шапка
  '<xf fontId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+   // 2 клетка
  '<xf fontId="1" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>'+          // 3 имя
  '<xf fontId="1" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+ // 4 ++
  '<xf fontId="2" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+ // 5 −
  '<xf fontId="1" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+ // 6 итог
  '<xf fontId="3" applyFont="1"/>'+                                                                          // 7 заголовок
  '<xf fontId="1" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+ // 8 выходные в шапке
  '<xf fontId="2" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>'+          // 9 должность
  '<xf fontId="0" fillId="6" borderId="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+ // 10 доля
  '<xf fontId="4" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+ // 11 штраф
  '</cellXfs></styleSheet>';
var enc=new TextEncoder();
var CRC=(function(){ var t=[],c; for(var n=0;n<256;n++){ c=n; for(var k=0;k<8;k++) c=c&1?0xEDB88320^(c>>>1):c>>>1; t[n]=c>>>0; } return t; })();
function crc32(b){ var c=0xFFFFFFFF; for(var i=0;i<b.length;i++) c=CRC[(c^b[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; }
function zip(files){ // без сжатия (STORE) — Excel и Numbers открывают
  var parts=[], cen=[], off=0;
  files.forEach(function(f){
    var name=enc.encode(f[0]), data=enc.encode(f[1]), crc=crc32(data);
    var h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true); h.setUint16(4,20,true); h.setUint16(6,0x0800,true); h.setUint32(14,crc,true); h.setUint32(18,data.length,true); h.setUint32(22,data.length,true); h.setUint16(26,name.length,true);
    parts.push(new Uint8Array(h.buffer),name,data);
    var c=new DataView(new ArrayBuffer(46));
    c.setUint32(0,0x02014b50,true); c.setUint16(4,20,true); c.setUint16(6,20,true); c.setUint16(8,0x0800,true); c.setUint32(16,crc,true); c.setUint32(20,data.length,true); c.setUint32(24,data.length,true); c.setUint16(28,name.length,true); c.setUint32(42,off,true);
    cen.push(new Uint8Array(c.buffer),name);
    off+=30+name.length+data.length;
  });
  var csz=cen.reduce(function(s,a){ return s+a.length; },0), e=new DataView(new ArrayBuffer(22));
  e.setUint32(0,0x06054b50,true); e.setUint16(8,files.length,true); e.setUint16(10,files.length,true); e.setUint32(12,csz,true); e.setUint32(16,off,true);
  return new Blob(parts.concat(cen,[new Uint8Array(e.buffer)]),{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function buildXlsx(D, month){
  var all=days(month+'-01', monthEnd(month)), halves=[all.slice(0,15), all.slice(15)];
  var mp=month.split('-'), title=MON[+mp[1]-1]+' '+mp[0];
  var NC=16, totC=col(2+NC), firstC=col(2), lastC=col(1+NC);   // A имя, B должность, C..R дни, S итог
  function grid(kind){
    var rows=[{c:[{v:(kind==='tabel'?'Табель':'График')+' · кухня Olly · '+title,s:7}],h:22},null], totRef={};
    halves.forEach(function(list,hi){
      var head1=['ФИО','Должность'].map(function(v){ return {v:v,s:1}; }), head2=[{v:'',s:1},{v:'',s:1}];
      for(var i=0;i<NC;i++){ var d=list[i]; if(d){ var w=pd(d).getDay(), we=w===0||w===6; head1.push({v:pd(d).getDate(),s:we?8:1}); head2.push({v:WD[w],s:we?8:1}); } else { head1.push({v:'',s:1}); head2.push({v:'',s:1}); } }
      if(kind==='tabel'){ head1.push({v:'Дни',s:1}); head2.push({v:'',s:1}); }
      rows.push({c:head1,h:18},{c:head2,h:16});
      D.crew.forEach(function(u){
        var r=rows.length+1, c=[{v:u.name,s:3},{v:u.post||u.team,s:9}];
        for(var i=0;i<NC;i++){ var d=list[i];
          if(!d){ c.push({v:'',s:2}); continue; }
          if(kind==='tabel'){ var m=markOf(D,u.name,d).v, n=Number(m);
            c.push(m==='++'?{v:'++',s:4}:m==='-'?{v:'-',s:5}:m==='+'?{v:'+',s:2}:m&&isFinite(n)?{v:n,s:10}:{v:'',s:2}); }
          else { var s=D.sched[u.name+'|'+d]||''; c.push(s==='вых'?{v:'вых',s:5}:{v:s,s:isDouble(s)?4:2}); }
        }
        if(kind==='tabel'){ var rg=firstC+r+':'+lastC+r; c.push({f:'COUNTIF('+rg+',"+")+2*COUNTIF('+rg+',"++")+SUM('+rg+')',s:6}); (totRef[u.name]=totRef[u.name]||[]).push(totC+r); }
        rows.push({c:c,h:17});
      });
      rows.push(null);
    });
    return {rows:rows, tot:totRef};
  }
  var tab=grid('tabel'), gr=grid('sched');
  var fines={}, why={}; (D.fines||[]).forEach(function(f){ fines[f.user]=(fines[f.user]||0)+Number(f.amount||0); (why[f.user]=why[f.user]||[]).push(pd(f.date).getDate()+'.'+mp[1]+' '+(f.reason||'')+' — '+Number(f.amount)); });
  var sum=[{c:[{v:'Итоги · '+title,s:7}],h:22},null,{c:['ФИО','Должность','Отработано смен','Штрафы, ₸','За что'].map(function(v){ return {v:v,s:1}; }),h:18}];
  D.crew.forEach(function(u){
    sum.push({c:[{v:u.name,s:3},{v:u.post||u.team,s:9},{f:(tab.tot[u.name]||[]).map(function(x){ return "'Табель'!"+x; }).join('+')||'0',s:6},fines[u.name]?{v:fines[u.name],s:11}:{v:'',s:2},{v:(why[u.name]||[]).join('; '),s:9}],h:17});
  });
  var w=[24,14].concat(Array(NC).fill(5.4)), files=[
    ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+[1,2,3].map(function(i){ return '<Override PartName="/xl/worksheets/sheet'+i+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('')+'</Types>'],
    ['_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Табель" sheetId="1" r:id="rId1"/><sheet name="Итоги" sheetId="2" r:id="rId2"/><sheet name="График" sheetId="3" r:id="rId3"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>'],
    ['xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+[1,2,3].map(function(i){ return '<Relationship Id="rId'+i+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+i+'.xml"/>'; }).join('')+'<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml',STYLES],
    ['xl/worksheets/sheet1.xml',sheetXml(tab.rows, w.concat([7]), [2,4])],
    ['xl/worksheets/sheet2.xml',sheetXml(sum, [24,16,16,12,60], [0,3])],
    ['xl/worksheets/sheet3.xml',sheetXml(gr.rows, [24,14].concat(Array(NC).fill(10.5)), [2,4])]
  ];
  return zip(files);
}
function exportXlsx(){
  var t=T(), D=t.data, mp=t.month.split('-');
  var blob=buildXlsx(D, t.month), name='Табель_'+MON[+mp[1]-1]+'_'+mp[0]+'.xlsx';
  var file=null; try{ file=new File([blob],name,{type:blob.type}); }catch(e){}
  if(file && navigator.canShare && navigator.canShare({files:[file]})){ navigator.share({files:[file], title:name}).catch(function(){}); return; }
  var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },3000);
  toast('Файл «'+name+'» скачан');
}
// карточка-вход на вкладке «Смена»: сегодняшняя смена человека
function teamEntryHtml(){
  var D=state.team&&state.team.data, s='';
  if(D && D.sched) s=D.sched[me().name+'|'+today()]||'';
  return '<button class="tm-entry" data-sh="team">'+ic('team')+'<span><b>График и табель</b><small>'+(isMgr()?'Смены кухни и отработанные дни':'Мои смены и отработанные дни')+'</small></span>'+(s?'<span class="tm-today">Сегодня '+esc(s==='вых'?'выходной':shortShift(s))+'</span>':ic('chev'))+'</button>';
}
window.renderTeam=renderTeam; window.teamEntryHtml=teamEntryHtml; window.teamBuildXlsx=buildXlsx;
})();
