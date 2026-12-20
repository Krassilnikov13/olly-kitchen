// Интерфейс отработок. Использует общую навигацию и API Olly plus.
function renderLab(id){
  const root=$('root'),session=auth;
  root.innerHTML=header({title:id?'Отработка':'Лист отработок'})+'<main class="lab" id="lab"><div class="loading">Загрузка…</div></main>';
  const host=$('lab'), fresh=id==='new', key=fresh?'':id;
  let dirty=false,busy=false;
  const live=()=>host.isConnected&&session===auth;
  const btn=(label,cls='ghost')=>'<button type="button" class="btn '+cls+'">'+esc(label)+'</button>';
  const options=(arr,v)=>arr.map(x=>'<option '+(v===x?'selected':'')+'>'+esc(x)+'</option>').join('');
  const field=(label,html)=>'<label class="labField">'+label+html+'</label>';
  const input=(k,v,n=false)=>'<input name="'+k+'" value="'+esc(v)+'" '+(n?'inputmode="decimal"':'')+'>';
  const select=(k,a,v)=>'<select name="'+k+'">'+options(a,v)+'</select>';
  const area=(k,v)=>'<textarea name="'+k+'">'+esc(v)+'</textarea>';
  const okExit=()=>!busy&&(!dirty||confirm('Несохранённые изменения пропадут. Продолжить?'));
  root.querySelector('.nav-back').onclick=ev=>{ev.stopPropagation();if(okExit())go(id?'#/lab':'#/me');};
  function failure(e){if(live()){host.innerHTML=emptyBox('Не удалось загрузить',esc(e.message))+btn('Повторить');host.querySelector('button').onclick=()=>renderLab(id);}}
  if(!id){
    api('labList').then(res=>{
      if(!live())return;
      host.innerHTML='<h1>Отработки</h1>'+btn('Новая отработка','primary')+'<div class="labPair"><input type="search" placeholder="Поиск"><select>'+options(['Все статусы',...OllyLab.statuses,'В ТТК'],'Все статусы')+'</select></div><div id="trialItems"></div>';
      host.querySelector('button').onclick=()=>go('#/lab/new');
      const q=host.querySelector('input'),filter=host.querySelector('select');
      function draw(){
        const items=res.items.filter(i=>low(i.name).includes(low(q.value.trim()))&&(!filter.selectedIndex||filter.value===(i.created?'В ТТК':i.status)));
        $('trialItems').innerHTML=items.map(i=>'<button data-trial="'+esc(i.id)+'"><span>'+esc(i.created?'В ТТК':i.status)+' · '+(i.type==='pf'?'ПФ':'Блюдо')+'</span><b>'+esc(i.name)+'</b><small>Версия '+i.version+' · '+esc(i.author)+' · '+esc(fmtTime(i.time))+'</small></button>').join('')||emptyBox('Пока пусто','Здесь будут идеи и версии рецептур');
        $('trialItems').querySelectorAll('button').forEach(b=>b.onclick=()=>go('#/lab/'+b.dataset.trial));
      }
      q.oninput=filter.onchange=draw;draw();
    }).catch(failure);return;
  }
  api('labRead',{id:key}).then(res=>{
    if(!live())return;
    const versions=res.history,last=versions.length,latest=versions[last-1];
    function edit(v){
      dirty=false;
      const d=v?versions[v-1].data:{name:'',status:'Идея',type:'dish',yieldUnit:'г',halls:'Olly',rows:[],photos:[]};
      const existing=d.photos.slice();
      const historyBar=last?field('История версий','<select id="versions">'+versions.slice().reverse().map(a=>'<option value="'+a.version+'" '+(a.version===v?'selected':'')+'>№ '+a.version+' · '+esc(fmtTime(a.time))+' · '+esc(a.author)+'</option>').join('')+'</select>'):'';
      host.innerHTML=historyBar+'<div id="labCompare"></div><form id="labForm"><fieldset>'+
        field('Название',input('name',d.name))+'<div class="labPair">'+field('Тип',select('type',['Блюдо','ПФ'],d.type==='pf'?'ПФ':'Блюдо'))+field('Статус',select('status',OllyLab.statuses,d.status))+'</div>'+
        '<h2>Состав</h2><div id="labRows"></div><div class="labPair">'+btn('Добавить продукт')+'<select id="labPf" aria-label="Добавить ПФ"><option value="">Добавить ПФ</option>'+res.refs.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('')+'</select></div>'+
        '<div class="labPair">'+field('Фактический выход',input('yield',d.yield,true))+field('Единица',select('yieldUnit',Core.UNITS,d.yieldUnit))+'</div>'+
        field('Технология для ТТК',area('tech',d.tech))+'<h2>Только для команды отработки</h2>'+
        field('Заметки и корректировки',area('notes',d.notes))+field('Идея или ссылка на референс',area('reference',d.reference))+
        '<div class="labPics"></div>'+field('Фото проб и референсы · до 4','<input type="file" id="labFiles" accept="image/*" multiple>')+
        '<h2>Куда пойдёт ТТК</h2>'+field('Цех',select('section',Core.SECTIONS,d.section))+
        '<div id="labVenue">'+field('Меню',select('menu',['Основное','Special'],d.special?'Special':'Основное'))+
        field('Категория','<input list="labCategories" name="menuSection" value="'+esc(d.menuSection)+'"><datalist id="labCategories">'+options(Core.MENU_ORDER)+'</datalist>')+
        Core.HALLS.map(h=>'<label class="labHall"><input type="checkbox" name="hall" value="'+esc(h)+'" '+(d.halls.split(',').includes(h)?'checked':'')+'>'+esc(h)+'</label>').join('')+'</div></fieldset>'+
        '<div class="save-bar">'+(res.created?btn('Открыть ТТК','primary'):btn(v<last?'Сохранить как новую версию':'Сохранить версию','primary')+(last&&v===last&&d.status==='Утверждено'?btn('Создать ТТК','labPublish'):''))+'</div></form>';
      const form=$('labForm'),fields=form.elements;
      const val=k=>fields.namedItem(k).value;
      const actions=form.querySelectorAll('.save-bar button');
      function change(){dirty=true;if(actions[1])actions[1].disabled=true;}
      form.onsubmit=e=>e.preventDefault();form.oninput=form.onchange=change;
      function type(){ $('labVenue').hidden=val('type')==='ПФ'; }
      fields.namedItem('type').onchange=type;type();
      function add(r){
        const row=document.createElement('div');row.className='labRow';row.dataset.ref=r.refCardId||'';
        row.innerHTML='<div class="labName">'+field(r.refCardId?'Полуфабрикат':'Продукт',input('ingredient',r.name))+'<button type="button" aria-label="Удалить строку">×</button></div><div class="labQty">'+field('Брутто',input('gross',r.gross,true))+field('Нетто',input('net',r.net,true))+field('Ед.',select('unit',Core.UNITS,r.unit))+'</div>'+field('Примечание в ТТК',input('note',r.note));
        if(r.refCardId)row.querySelector('input').readOnly=true;
        row.querySelector('button').onclick=()=>{row.remove();change();};$('labRows').appendChild(row);return row;
      }
      d.rows.forEach(add);
      $('labPf').previousElementSibling.onclick=()=>{add({}).querySelector('input').focus();change();};
      $('labPf').onchange=function(){if(this.value)add({name:this.options[this.selectedIndex].text,refCardId:this.value});this.value='';};
      d.photos.forEach(photo=>{
        const wrap=document.createElement('div');wrap.innerHTML='<img alt="Проба">'+btn('Убрать');
        form.querySelector('.labPics').appendChild(wrap);
        wrap.querySelector('button').onclick=()=>{existing.splice(existing.indexOf(photo),1);wrap.remove();change();};
        api('labPhoto',{id:key,photo}).then(a=>{wrap.firstChild.src=a.data;}).catch(()=>{wrap.firstChild.alt='Нет фото';});
      });
      if(last)$('versions').onchange=function(){if(okExit())edit(Number(this.value));else this.value=v;};
      if(last>1){
        const other=v===last?v-1:last;
        const a=versions[other-1].data;
        function summary(x){return x.rows.map(r=>r.name+' · '+(r.gross||'—')+' / '+(r.net||'—')+' '+r.unit).join('\n')+'\nВыход '+(x.yield||'—')+' '+x.yieldUnit+'\n'+x.notes;}
        $('labCompare').innerHTML='<details><summary>Сравнить № '+other+' и № '+v+'</summary><small>Брутто / нетто</small><div class="labPair">'+[other,v].map(n=>'<section><b>№ '+n+'</b><p>'+esc(summary(versions[n-1].data))+'</p></section>').join('')+'</div></details>';
      }
      const lock=on=>{busy=on;form.querySelector('fieldset').disabled=on||res.created;actions.forEach(b=>b.disabled=on);if(last)$('versions').disabled=on;};
      if(res.created){lock(false);actions[0].onclick=()=>go('#/c/lab_'+key);return;}
      async function send(publish){
        if(busy||!live())return;
        if(publish&&(dirty||!confirm('Создать ТТК из версии № '+last+'? Карта появится у поваров. История останется в отработках.')))return;
        const data={};
        ['name','status','yield','yieldUnit','tech','notes','reference','section','menuSection'].forEach(k=>data[k]=val(k));
        data.type=val('type')==='ПФ'?'pf':'dish';data.special=val('menu')==='Special';data.photos=existing;
        data.halls=Array.from(form.querySelectorAll('[name=hall]:checked')).map(b=>b.value).join(',');
        data.rows=Array.from(form.querySelectorAll('.labRow')).map(row=>{
          const get=k=>row.querySelector('[name='+k+']').value;
          return {name:get('ingredient'),gross:get('gross'),net:get('net'),unit:get('unit'),note:get('note'),refCardId:row.dataset.ref};
        });
        const files=Array.from($('labFiles').files);
        if(files.length+existing.length>4)return toast('До четырёх фото на версию');
        lock(true);
        try{
          const images=[];for(const file of files)images.push(await compressImage(file));
          if(!live())return;
          const result=await api(publish?'labPublish':'labSave',{id:key,version:last,data,images});
          if(!live())return;
          dirty=false;busy=false;
          if(publish){state.index=null;state.cards={};state.log=null;state.tab=data.type==='pf'?'pf':data.special?'special':data.section===Core.SECTIONS[1]?'cold':'hot';state.q='';state.hall='all';go('#/c/'+result.id);return;}
          toast('Сохранена версия № '+result.version);
          if(fresh)location.replace('#/lab/'+result.id);else {renderLab(key);window.scrollTo(0,0);}
        }catch(e){if(live()){lock(false);if(dirty&&actions[1])actions[1].disabled=true;toast(e.message);}}
      }
      actions[0].onclick=()=>send(false);if(actions[1])actions[1].onclick=()=>send(true);
    }
    edit(last);
  }).catch(failure);
}
