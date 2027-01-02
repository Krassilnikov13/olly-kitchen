/* ---------- ГРАФИК И ТАБЕЛЬ ПОВАРОВ ----------
 * Экран #/team: две вкладки — «График» (кто когда работает) и «Табель» (что отработано).
 * Табель сам заполняется из графика: смена → «+», 7:00-00:00 → «++», выходной → «−».
 * Шеф и су-шефы правят клетки, повар видит график кухни и только свои дни в табеле,
 * бухгалтер видит всё и выгружает Excel. Деньги не считаем — только штрафы фиксируем.
 */
(function(){
var css = `
/* Olly plus · расписание */
.tm-screen,.tm-entry,.tm-panel{
  --tm-accent:#ff812e;--tm-soft:#b0b0ba;--tm-surface:#151518;--tm-edge:#2b2b30;
  color:#fafafa;font-family:-apple-system,BlinkMacSystemFont,system-ui,sans-serif;
  font-variant-numeric:tabular-nums;color-scheme:dark
}
main.tm-screen{min-width:0;max-width:100%;box-sizing:border-box;padding-inline:14px}
.tm-screen *,.tm-panel *{box-sizing:border-box}
:is(.tm-screen,.tm-panel) button,.tm-entry{
  -webkit-tap-highlight-color:transparent;touch-action:manipulation;
  transition:transform 170ms ease,background-color 180ms ease,box-shadow 180ms ease
}
:is(.tm-screen,.tm-panel) button:enabled:active,.tm-entry:active{transform:scale(.965);filter:brightness(1.23)}
:is(.tm-screen,.tm-panel) button:focus-visible,.tm-entry:focus-visible{outline:2px solid #fff;outline-offset:-3px}
.tm-screen .tm-tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;background:#1e1e22;border-radius:19px;padding:4px;box-shadow:inset 0 0 0 1px #ffffff09}
.tm-screen .tm-tabs button{display:flex;gap:7px;align-items:center;justify-content:center;min-height:44px;border:0;border-radius:15px;font:600 15px/1.2 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;color:var(--tm-soft);background:transparent;padding:4px}
.tm-screen .tm-tabs .sel{background:#fafafa;color:#101012;box-shadow:0 2px 7px #0004}
.tm-icon{display:block;width:18px;height:18px;flex:none;pointer-events:none}
.tm-nav{display:grid;grid-template-columns:44px 1fr 44px;align-items:center;gap:5px;margin:12px 0}
.tm-nav b{text-align:center;font-size:clamp(15px,4.6vw,19px);letter-spacing:-.04em;line-height:1.2;text-wrap:balance}
.tm-nav .chip{display:grid;place-items:center;min-width:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:#1c1c20;color:white}
.tm-nav svg{width:19px;height:19px}
.tm-tools{margin-bottom:12px}
.tm-tools .btn[data-tm]{display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px;width:100%;font-size:14px;line-height:1.2;font-weight:600;white-space:normal;padding:8px;border-radius:15px;border:none;background:#23170f;color:#ff9e5c;box-shadow:inset 0 0 0 1px #ff812e25}
.tm-screen [data-tm=xlsx]{display:flex;justify-content:center;align-items:center;gap:9px;min-height:52px;font-weight:650;font-size:16px;border-radius:18px;color:#111;background:#fafafa}
/* Первые 100 px + один день 50 px совпадают с начальным смещением графика. */
.tm-wrap{
  position:relative;isolation:isolate;overflow-x:auto;overscroll-behavior-x:contain;
  scroll-snap-type:x mandatory;scroll-padding-left:100px;scrollbar-width:none;
  -webkit-overflow-scrolling:touch;background:#101012;border-radius:19px;
  box-shadow:0 0 0 1px #ffffff10;padding:0 0 6px
}
.tm-wrap::-webkit-scrollbar{display:none}
.tm-more{display:flex;justify-content:flex-end;margin:-2px 2px 8px}
.tm-more button{display:inline-flex;align-items:center;gap:7px;height:32px;padding:0 13px;border:0;border-radius:16px;background:#1b1b1e;color:#b4b4be;font:600 13px/1 -apple-system,BlinkMacSystemFont,system-ui,sans-serif}
.tm-more button span{letter-spacing:1px;font-size:10px;color:#8a8a94}
/* строка с числами закреплена: таблица листается внутри своей рамки, шапка дней остаётся сверху */
.tm tr:first-child>th{position:relative;z-index:3;will-change:transform}
.tm tr:first-child>th.nm{position:sticky;left:0;z-index:4}
.tm-wrap .tm{width:max-content;table-layout:auto;border-collapse:separate;border-spacing:0;font-size:12px;line-height:1.15;color:#fafafa}
.tm th,.tm td{padding:0;border:none;text-align:center;vertical-align:middle}
.tm .nm{position:sticky;left:0;z-index:2;background:#101012;text-align:left;width:100px;min-width:100px;max-width:100px;padding:0 6px 0 10px;box-shadow:5px 0 8px -5px #000}
.tm .nm button{line-height:1.12;appearance:none;background:none;color:inherit;border:0;display:flex;flex-direction:column;justify-content:center;gap:2px;text-align:left;min-height:44px;width:100%;padding:0;cursor:pointer;font:inherit}
.tm .nm b,.tm .nm small{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tm .nm b{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere;line-height:1.12;font-size:13px;font-weight:650;letter-spacing:-.03em}
.tm .nm small{font-size:11px;color:var(--tm-soft)}
.tm th.nm,.tm .dh{background:#1b1b1f;color:var(--tm-soft);font-size:11px;font-weight:550;height:54px}
.tm th.nm{font-size:12px}
.tm .dh,.tm .tot,.tm tr:not(.grp)>td:not(.nm){width:50px;min-width:50px;max-width:50px;padding-right:4px}
.tm .dh{scroll-snap-align:start}
.tm .dh b{display:block;font-size:15px;color:white;font-weight:700;margin-bottom:2px}
.tm .dh.we{color:#ffab71}
.tm .dh.td{color:var(--tm-accent);font-weight:700}
.tm .dh.td b{background:var(--tm-accent);color:#170d05;border-radius:18px;line-height:24px;width:30px;margin:0 auto 1px}

/* Цвет привязан к группе, даже если в табеле виден только один цех. */
.tm .grp td{text-align:left;height:39px;padding:5px 0 4px}
.tm .grp span{
  --band:180,186,200;
  position:sticky;left:0;display:flex;align-items:center;gap:7px;
  width:276px;max-width:100%;min-height:30px;padding:4px 10px;
  background:linear-gradient(95deg,rgba(var(--band),.16),rgba(var(--band),.065) 57%,transparent);
  color:rgb(var(--band));font-size:11.5px;font-weight:700;
  line-height:1.2;letter-spacing:.065em;text-transform:uppercase;
}
.tm .grp span[data-group="Шеф"]{--band:128,230,204}
.tm .grp span[data-group="Су-шеф"]{--band:208,174,255}
.tm .grp span[data-group="ГЦ"]{--band:255,126,110}
.tm .grp span[data-group="ХЦ"]{--band:108,209,255}
.tm .grp span[data-group="Помощник"]{--band:118,220,192}
.tm tr:not(.grp)>td{height:48px}
.tm .c{
  appearance:none;display:flex;align-items:center;justify-content:center;width:46px;height:44px;
  padding:1px;border:0;border-radius:12px;background:var(--tile,#202024);color:var(--tone,#eee);
  font:650 12.5px/1.1 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;font-variant-numeric:tabular-nums;
  letter-spacing:-.035em;white-space:normal;overflow-wrap:anywhere;cursor:pointer;
  box-shadow:inset 0 0 0 1px #ffffff09
}
.tm button:disabled{opacity:1;cursor:default;-webkit-text-fill-color:currentColor}
.tm .c{position:relative}
.tm td .c.sw{box-shadow:inset 0 0 0 2px #9fb4ff!important;border-color:#9fb4ff!important;border-style:solid!important}
.tm td .c.sub{box-shadow:inset 0 0 0 2px #ffd37b!important;border-color:#ffd37b!important;border-style:solid!important}
.tm td .c.sw.sub{box-shadow:inset 0 0 0 2px #ffd37b,0 0 0 2px #9fb4ff!important}
.tm-sub svg{display:block;width:11px;height:11px;filter:drop-shadow(0 0 3px rgba(255,211,123,.45))}
.tm-sub{position:absolute;left:4px;top:4px;font:400 10px/1 -apple-system,system-ui,sans-serif;font-style:normal;letter-spacing:0;color:#ffd37b;-webkit-text-fill-color:#ffd37b}
.tm-subinfo{padding:12px 14px;border-radius:14px;background:#2a2412;color:#ffe3a1;font-size:15px}
.tm-names{display:flex;flex-wrap:wrap;gap:8px}.tm-names button{appearance:none;border:0;border-radius:14px;background:#232327;color:#fff;padding:10px 12px;font-size:15px;display:flex;flex-direction:column;align-items:flex-start;gap:2px}.tm-names small{color:#ffd37b;font-size:11.5px}
.tm-sw{position:absolute;right:3px;bottom:2px;font:700 8.5px/1 -apple-system,system-ui,sans-serif;font-style:normal;letter-spacing:0;color:#b9caff;-webkit-text-fill-color:#b9caff}
.tm .s1{--tile:#362911;--tone:#ffd37b}
.tm .s2{--tile:#212949;--tone:#b9caff}
.tm .s3{--tile:#11342e;--tone:#80e6cc}
.tm .s4{--tile:#302146;--tone:#d4b6ff}
.tm .s5{--tile:#46240f;--tone:#ffab69}
.tm .c.off,.tm .c.m-n{--tile:#151518;--tone:#aaaab6;box-shadow:inset 0 0 0 1px #303036;font-weight:500}
.tm .c.off{font-size:11.5px}
.tm .c.m-p{--tile:#123b29;--tone:#72efa3;font-size:20px}
.tm .c.m-pp{--tile:#492710;--tone:#ffac6b;font-size:17px}
.tm .c.m-n{font-size:19px}
.tm .c.m-f{--tile:#252f50;--tone:#becdff;font-size:15px}
.tm .c.vac{--tile:#2c2342;--tone:#d2b4ff;font-size:11.5px;font-weight:650}
.tm .c.sick{--tile:#3a2226;--tone:#ff9fa6;font-size:11.5px;font-weight:650}
.tm .nm small.fired{color:#ff8a80}
.tm-menu{display:flex;flex-direction:column;gap:8px;margin:12px 0}
.tm-menu .btn{width:100%}
.tm .c.auto{background:#111c17;color:#79ad90;border:1px dashed #385548;font-weight:500;box-shadow:none}
.tm .c.auto.m-pp{background:#251b14;color:#c49977;border-color:#61442b}
.tm .c.auto.m-n{background:#111113;color:#888892;border-color:#39393f}
.tm .c.td{outline:1.5px solid var(--tm-accent);outline-offset:-1.5px}
.tm .tot{font-size:16px;font-weight:700;color:#fff;overflow-wrap:anywhere}
.tm .tot small{display:block;font-size:10px;color:#ff928c}
.tm-half{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:650;margin:19px 2px 9px}
.tm-half:after{content:"";flex:1;height:1px;background:#262629}
.tm-screen .ck-prog{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;border-radius:19px;padding:16px;color:#dadade;font-size:14px;background:linear-gradient(110deg,#19191c,#291b12);box-shadow:inset 0 0 0 1px #ff812e2b}
.tm-screen .ck-prog b{color:#ff9953;font-size:22px;letter-spacing:-.04em}
.tm-legend{display:flex;flex-wrap:wrap;align-items:center;gap:9px 14px;font-size:12px;color:#c5c5ce;margin:16px 3px 10px}
.tm-legend span{display:inline-flex;align-items:center;gap:5px}
.tm-legend b{font-size:15px}
.tm-legend i{width:9px;height:9px;border-radius:50%}
.tm-legend .tm-note{flex-basis:100%;line-height:1.45;color:var(--tm-soft)}
.tm-note:before{content:"";width:12px;height:12px;border:1px dashed #79ad90;border-radius:4px;flex:none}
.tm-screen .edit-info{margin:12px 2px 0;color:#aaaab4;font-size:13px;line-height:1.45}
/* Окна редактирования */
.sheet:has(> .tm-panel){padding-top:10px;overscroll-behavior:contain;background:#17171b;border-top:1px solid #ffffff16;max-height:90dvh;animation:tm-rise 210ms ease-out}
.tm-panel:before{content:"";display:block;width:36px;height:4px;border-radius:8px;background:#55555d;margin:0 auto 17px}
.tm-panel h2{font-size:23px;letter-spacing:-.035em;margin:0;text-align:left;overflow-wrap:anywhere}
.tm-panel .sub2{color:#bcbcc5;font-size:14px;margin:5px 0 19px;text-align:left}
.tm-panel .sub2 b{color:#fff}
.tm-panel .field{margin:15px 0 0}
.tm-panel .field>label{margin:0 0 8px;color:#dedee6;font-weight:550;font-size:14px}
.tm-panel .two{display:flex;gap:8px}
.tm-panel .inp{box-sizing:border-box;min-width:0;width:100%;min-height:48px;font-size:16px;background:#25252b;border:1px solid #ffffff0c;border-radius:14px;padding:10px 12px}
.tm-panel .inp:focus{border-color:var(--tm-accent)}
.tm-panel .inp::placeholder{color:#a6a6af}
.tm-panel .field-hint{margin:12px 0;color:#bcbcc6;font-size:13px;line-height:1.45}
.tm-panel .tm-alert{color:#ffbf8e;background:#30231c;padding:10px 12px;border-radius:12px}
.tm-panel .actions{display:flex;gap:8px;margin-top:18px}
.tm-panel .btn{min-height:48px;min-width:0;padding:10px 12px;border-radius:16px;font-size:15px;line-height:1.2;white-space:normal}
.tm-panel .actions .btn:last-child:not(:first-child){flex:1.45}
.tm-panel .two .btn,.tm-panel #tm_go{background:var(--tm-accent);color:#130900;min-width:55px}
.tm-panel #tm_clr{color:#ff928c;background:#392124}
.tm-panel #tm_am{flex:0 0 40%}
.tm-chips{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:8px 0 12px}
.tm-chips.tm-cycle{grid-template-columns:repeat(4,minmax(0,1fr))}
.tm-chips button{appearance:none;position:relative;min-height:49px;min-width:0;border-radius:14px;border:1px solid #ffffff08;background:#28282e;color:#fafafa;font:inherit;font-weight:600;font-size:15px;cursor:pointer;padding:9px 2px;overflow-wrap:anywhere}
.tm-chips button.sel{background:#40291b;color:#ffaf78;border-color:var(--tm-accent);box-shadow:inset 0 0 0 .5px var(--tm-accent)}
.tm-chips button small{display:block;font-size:11px;font-weight:500;margin-top:3px;color:#bdbdc9}
.tm-chips button.sel small{color:inherit}
.tm-chips [data-mk]{font-size:19px}
.tm-chips [data-mk]:nth-child(n+4) small{display:none}
.tm-chips [data-mk="+"]:not(.sel){color:#72efa3}
.tm-chips [data-mk="++"]:not(.sel){color:#ffac6b}
.tm-fine{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid #ffffff12;font-size:15px}
.tm-fine span{overflow-wrap:anywhere}
.tm-fine b{white-space:nowrap}
.tm-fine small{display:block;color:var(--tm-soft);font-size:12px;margin-top:4px}
.tm-fine button{border:none;background:#382121;color:#ff928c;font-size:21px;cursor:pointer;min-width:44px;min-height:44px;border-radius:14px}
.tm-entry{display:flex;align-items:center;gap:10px;width:100%;margin:0 0 14px;padding:14px;border:none;border-radius:18px;background:#19191d;text-align:left;cursor:pointer}
.tm-entry svg:first-child{color:var(--tm-accent);flex:none}
.tm-entry b{display:block;font-size:16px}.tm-entry small{display:block;color:var(--tm-soft);font-size:13px;margin-top:2px}
.tm-entry>span:not(.tm-today){min-width:0;flex:1}
.tm-entry .tm-today{margin-left:auto;flex:none;white-space:nowrap;font-size:17px;font-weight:700;color:var(--tm-accent);text-align:right;font-variant-numeric:tabular-nums}
.tm-entry .tm-today.off{color:#80e6cc}
/* карточка «График и табель» на Смене: зелёное свечение, как у таблицы */
.tm-entry{background:radial-gradient(120% 140% at 0% 0%,rgba(128,230,204,.13),transparent 60%),radial-gradient(80% 120% at 100% 100%,rgba(128,230,204,.08),transparent 60%),#141917;box-shadow:0 0 0 1px rgba(128,230,204,.2),0 0 24px -6px rgba(128,230,204,.32)}
.tm-entry svg:first-child{color:#80e6cc;filter:drop-shadow(0 0 6px rgba(128,230,204,.5))}
.tm-entry>svg:last-child{color:#80e6cc}
.tm-entry .tm-today small{display:block;margin:0 0 1px;font-size:11px;font-weight:600;color:var(--tm-soft);text-transform:uppercase;letter-spacing:.06em}
@keyframes tm-rise{from{opacity:.6;transform:translateY(14px)}to{opacity:1;transform:none}}
.tm-screen .tm-tabs{background:#18181b;border-radius:17px;padding:3px}
.tm-screen .tm-tabs button{border-radius:14px;font-size:15px}
.tm-nav{margin:8px 0}
.tm-nav b{font-size:19px}
.tm-nav .chip{background:radial-gradient(circle,#1d1d20 56%,transparent 59%);color:#fafafa}
.tm-tools{margin-bottom:11px}
.tm-tools .btn[data-tm]{color:#ff994f;background:#21170f;border:0;border-radius:15px;font-weight:550}
.tm-wrap{background:#101012;box-shadow:none;border-radius:20px;padding-bottom:0}
/* зелёное свечение по таблице: мягко из углов и тонкий светящийся край */
.tm-wrap{background:radial-gradient(120% 60% at 0% 0%,rgba(128,230,204,.10),transparent 55%),radial-gradient(90% 50% at 100% 100%,rgba(128,230,204,.07),transparent 60%),#101012;box-shadow:0 0 0 1px rgba(128,230,204,.16),0 0 26px -6px rgba(128,230,204,.28)}
.tm .nm{background:linear-gradient(90deg,#0f1513,#101012)}
.tm tr:first-child>th.nm,.tm tr:first-child>th.dh:not(.td){background:#141b19}
.tm .nm{box-shadow:none}
.tm .nm b{font-size:14px;letter-spacing:-.025em;font-weight:620}
.tm .nm small{margin-top:2px;color:#a2a2ac}
.tm .grp td{height:34px;padding:0}
.tm .grp span{min-height:34px;width:245px;letter-spacing:.07em;font-size:11px;line-height:14px;background:radial-gradient(ellipse 98% 95% at 0% 50%,rgba(var(--band),.205),transparent 100%)}
.tm tr:not(.grp)>td{height:47px}
.tm .c{box-shadow:none;font-size:13px;border-radius:12px;height:43px;background:var(--tile,#1b1b1e)}
.tm .s1,.tm-panel .tm-chips .s1{--tile:#302511}.tm .s2,.tm-panel .tm-chips .s2{--tile:#1d2440}.tm .s3,.tm-panel .tm-chips .s3{--tile:#0f3029}.tm .s4,.tm-panel .tm-chips .s4{--tile:#2c1f40}.tm .s5,.tm-panel .tm-chips .s5{--tile:#3c2112}
.tm .c.off,.tm .c.m-n{background:transparent;box-shadow:none;color:#9999a5}
.tm .c.auto.m-n{background:transparent;border-color:#39393f}
@supports selector(td:has(>button)){.tm .c.td{outline:0}}
.tm .dh,.tm .tot,.tm tr:not(.grp)>td:not(.nm){padding-inline:2px}
.tm .dh.td{background:#392519;color:#ffae73}
.tm .dh.td b{width:26px;line-height:26px}
.tm td:has(>.c.td){background:#392519}
.tm .grp+tr>td:has(>.c.td){box-shadow:0 -34px #392519}
.tm-half{margin:14px 2px 9px;font-size:15px;letter-spacing:-.02em;color:#dddde2}
.tm-half:after{display:none}
.tm-screen .ck-prog{position:relative;overflow:hidden;flex-direction:column;align-items:flex-start;gap:3px;background:linear-gradient(115deg,#1b1919,#292019);padding:16px 18px;color:#d1c7be;box-shadow:inset 0 0 0 1px #ffffff10}
.tm-screen .ck-prog b{color:white;font-size:29px}
.tm-screen .ck-prog svg{position:absolute;right:-10px;top:50%;transform:translateY(-50%);width:127px;opacity:.63}
.tm-legend{gap:9px 12px}
.overlay:has(.tm-panel){background:#0007;backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px)}
.sheet:has(>.tm-panel){border-radius:30px 30px 0 0;background:#161618;padding:9px 17px max(24px,env(safe-area-inset-bottom))}
.tm-panel h2{font-size:26px}
.tm-panel .sub2{margin:3px 0 21px;font-size:15px}
.tm-panel .tm-chips{gap:8px}
.tm-panel .tm-chips button{border:0;background:var(--tile,#262629);color:var(--tone,#eee);border-radius:15px;min-height:55px;font-size:16px;font-variant-numeric:tabular-nums}
.tm-panel .tm-chips [data-s="бол"],.tm-panel .tm-chips [data-s="вых"],.tm-panel .tm-chips [data-s="отп"]{font-size:13px}
.tm-panel .tm-chips button.sel{box-shadow:inset 0 0 0 2px #ff812e;background:#382519;color:#ffac71}
@supports selector(div:has(button)){
.tm-panel .tm-chips [data-mk]{font-size:19px}
.tm-panel .tm-chips [data-mk="+"]:not(.sel){background:#123526;color:#77edac}
.tm-panel .tm-chips [data-mk="++"]:not(.sel){background:#392519;color:#ffad73}
.tm-panel .tm-chips [data-mk="отп"],.tm-panel .tm-chips [data-mk="бол"]{grid-column:span 3;font-size:14px;min-height:44px;display:flex;align-items:center;justify-content:center;gap:10px}
.tm-panel .tm-chips [data-mk="отп"] small,.tm-panel .tm-chips [data-mk="бол"] small{display:block;margin:0;font-size:14px;font-weight:500}
.tm-panel .tm-chips:has([data-mk]){grid-template-columns:repeat(6,1fr)}
.tm-panel .tm-chips [data-mk]:nth-child(-n+6){grid-column:span 2}
}
.tm-panel .two .inp{border-radius:15px;background:#242427}
.tm-panel .actions .btn{border-radius:24px}
.tm-panel .tm-menu .btn{font-size:16px;min-height:54px}
.tm-panel .tm-chips [data-mk="отп"],.tm-panel .tm-chips [data-mk="бол"]{font-size:0;gap:0}
.tm-panel .tm-chips [data-mk="отп"] small{color:#d2b4ff}
.tm-panel .tm-chips [data-mk="бол"] small{color:#ffacb3}
.tm-panel .tm-chips button{padding-inline:3px;overflow-wrap:anywhere}
.tm-panel .tm-chips [data-g]{font-size:14px}
/* широкий экран (Mac, планшет): таблица на всю ширину рамки, клетки растягиваются */
/* итоговые дни: зелёная колонка */
.tm .dh.sum{color:#80e6cc!important}.tm .dh.sum b{color:#bff5e6}
.tm tr:first-child>th.dh.sum{background:#16302a!important}
.tm td.tot{background:rgba(128,230,204,.07)}
.tm td.tot span{display:inline-flex;align-items:center;justify-content:center;min-width:40px;height:34px;padding:0 6px;border-radius:11px;background:rgba(128,230,204,.16);color:#a8f2dd;box-shadow:0 0 14px -3px rgba(128,230,204,.45);font-size:16px;font-weight:750}
.tm td.tot.all span{background:#2a6b58;color:#fff;box-shadow:0 0 18px -2px rgba(128,230,204,.6)}
.tm td.tot.zero span{background:none;box-shadow:none;color:#5d5d66}
@media(min-width:760px){
.tm-wrap .tm{width:100%;min-width:max-content}
.tm .dh,.tm .tot,.tm tr:not(.grp)>td:not(.nm){max-width:none;width:auto}
.tm .nm{width:150px;min-width:150px;max-width:150px}
.tm tr:not(.grp)>td:not(.nm) .c{width:calc(100% - 2px);max-width:96px;margin:0 auto}
}
@media(max-width:370px){
.tm-panel .tm-chips [data-s],.tm-panel .tm-chips [data-g]{font-size:12px}
.tm-panel .tm-chips [data-s="бол"]{font-size:11px}
.tm-panel .tm-chips [data-mk] small{font-size:10px}
.tm-panel .tm-chips button{padding-inline:1px}
.tm-screen .ck-prog svg{width:99px}
}

@media(max-width:360px){
  main.tm-screen{padding-inline:9px}
  .tm-panel .btn,.tm-chips button[data-s],.tm-tools .btn[data-tm]{font-size:13px}
  .tm-nav b{font-size:14px}
}
@media(prefers-reduced-motion:reduce){
  .tm-screen *,.tm-panel *,.tm-entry,.sheet:has(> .tm-panel),.overlay:has(.tm-panel){transition:none!important;animation:none!important;scroll-behavior:auto!important}
}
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
function shortShift(s){ if(!s) return ''; if(s==='вых'||s==='отп'||s==='бол') return s; var m=/^(\d+):(\d+)-(\d+):(\d+)$/.exec(s); if(!m) return s; return (+m[1])+(m[2]!=='00'?':'+m[2]:'')+'–'+m[3]+(m[4]!=='00'?':'+m[4]:''); }
function isDouble(s){ var m=/^(\d+):\d+-(\d+):\d+$/.exec(s||''); return !!m && +m[1]<=8 && (m[2]==='00'||+m[2]>=23||+m[2]<=4); }
function shiftCls(s){
  if(!s) return ''; if(s==='вых') return 'off'; if(s==='отп') return 'vac'; if(s==='бол') return 'sick'; if(isDouble(s)) return 's5';
  var h=+(s.split(':')[0]); return h>=20?'s4':h<=8?'s1':h>=12?'s2':'s3';
}
// отметка табеля: своя или по графику
function markOf(t,u,d){
  var k=u+'|'+d, m=t.marks[k];
  if(m!==undefined) return {v:m, auto:false};
  var s=t.sched[k];
  if(d>today()) return {v: s==='отп'||s==='бол'?s:'', auto:true}; // будущий отпуск видно заранее
  if(!s) return {v:'', auto:true};
  return {v: s==='вых'?'-':s==='отп'||s==='бол'?s:isDouble(s)?'++':'+', auto:true};
}
function markVal(v){ return v==='+'?1:v==='++'?2:(Number(v)||0); }
function markCls(v){ return v==='+'?'m-p':v==='++'?'m-pp':v==='-'?'m-n':v==='отп'?'vac':v==='бол'?'sick':v?'m-f':''; }
function markTxt(v){ return v==='-'?'−':v==='отп'||v==='бол'?v:v&&v!=='+'&&v!=='++'?String(v).replace('.',','):v; }
function fmt(n){ return String(Math.round(n*100)/100).replace('.',','); }

// ---------- данные и очередь правок (как в «Смене»: экран сразу, сервер пачкой) ----------
var tQ=[], tBusy=false, tSeq=0;
function T(){ if(!state.team) state.team={tab:'sched', anchor:monday(today()), month:today().slice(0,7), data:null, key:''}; return state.team; }
function period(){ var t=T(); return {from:t.month+'-01', to:monthEnd(t.month)}; } // график и табель — по месяцу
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
function swapOf(t,u,d){ return (t.swaps||{})[u+'|'+d]||''; }
var SW_TXT={'ГЦ':'гц','ХЦ':'хц','Шеф':'шеф','Су-шеф':'с/ш','Помощник':'пом'};
function setSwap(u,d,v){ var t=T().data; t.swaps=t.swaps||{}; if(v) t.swaps[u+'|'+d]=v; else delete t.swaps[u+'|'+d]; op({a:'swap',date:d,user:u,team:v}); }
function subOf(t,u,d){ return (t.subs||{})[u+'|'+d]||''; }                 // кого u заменил в этот день
function subBy(t,u,d){ var s=t.subs||{}, k; for(k in s){ if(s[k]===u && k.slice(-11)==='|'+d) return k.slice(0,-11); } return ''; }   // кто заменил u
function setSub(u,d,w){ var t=T().data; t.subs=t.subs||{}; if(w) t.subs[u+'|'+d]=w; else delete t.subs[u+'|'+d]; op({a:'sub',date:d,user:u,'with':w});
  if(w){ var a=markOf(t,u,d), b=markOf(t,w,d);
    if(a.v===''||a.v==='-') setMark(u,d,'+');          // вышел — смена
    if(b.auto&&(b.v==='+'||b.v==='++')) setMark(w,d,'-'); } }   // кого заменили — не работал
function setMark(u,d,m){ var t=T().data; if(m!=='') t.marks[u+'|'+d]=m; else delete t.marks[u+'|'+d]; op({a:'mark',date:d,user:u,mark:m}); }

// ---------- экран ----------
function grpRows(crew, cols, cell){
  var h='', g='';
  crew.forEach(function(u){
    if(u.team!==g){ g=u.team; h+='<tr class="grp"><td colspan="'+(cols+2)+'"><span data-group="'+esc(g)+'">'+esc({'Шеф':'Шеф','Су-шеф':'Су-шефы','ГЦ':'Горячий цех','ХЦ':'Холодный цех','Помощник':'Помощники'}[g]||g)+'</span></td></tr>'; }
    h+=cell(u);
  });
  return h;
}
function headRow(list, extra){
  var td=today();
  return '<tr><th class="nm" scope="col">Сотрудник</th>'+list.map(function(d){ var w=pd(d).getDay();
    return '<th class="dh'+(w===0||w===6?' we':'')+(d===td?' td':'')+'"><b>'+pd(d).getDate()+'</b>'+WD[w]+'</th>'; }).join('')+(extra||'')+'</tr>';
}
function nameCell(u, act){
  return '<td class="nm"><button'+(act?' data-tm="'+act+'" data-u="'+esc(u.name)+'"':' disabled')+'><b>'+esc(u.name)+'</b><small'+(u.fired?' class="fired">уволен':'>'+esc(u.post||u.team))+'</small></button></td>';
}
function renderTeam(){
  if(!canSee()){ go('#/'); return; }
  var t=T(), mgr=isMgr(), books=isBooks();
  if(books && t.tab==='sched' && !t._booksInit){ t._booksInit=1; t.tab='tabel'; }
  var html=header({back:true, title:'График и табель'})+'<main class="tm-screen">';
  html+='<div class="seg tm-tabs"><button class="'+(t.tab==='sched'?'sel':'')+'" data-tm="tab" data-v="sched"><svg class="tm-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="4"/><path d="M7 3v4m10-4v4M3 10h18M8 15h3"/></svg>График</button><button class="'+(t.tab==='tabel'?'sel':'')+'" data-tm="tab" data-v="tabel"><svg class="tm-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="4"/><path d="m8 12 3 3 5-6"/></svg>Табель</button></div>';
  var p=period();
  {
    var mp=t.month.split('-');
    html+='<div class="tm-nav"><button class="chip" data-tm="prev" aria-label="Раньше">'+ic('back')+'</button><b>'+MON[+mp[1]-1]+' '+mp[0]+'</b><button class="chip" data-tm="next" aria-label="Позже">'+ic('chev')+'</button></div>';
  }
  if(!load()){ $('root').innerHTML=html+'<div class="loading">Загрузка…</div></main>'; bind(); return; }
  var D=t.data, td=today();
  if(t.tab==='sched'){
    if(mgr) html+='<div class="tm-more"><button data-tm="more" aria-label="Действия с графиком"><span>•••</span>Действия</button></div>';
    var list=days(p.from,p.to);
    html+='<div class="tm-wrap" tabindex="0"><table class="tm">'+headRow(list)+grpRows(D.crew, list.length, function(u){
      return '<tr>'+nameCell(u, mgr?'row':'')+list.map(function(d){ var s=D.sched[u.name+'|'+d]||'';
        return '<td><button class="c '+shiftCls(s)+(d===td?' td':'')+'"'+(mgr?' data-tm="cell" data-u="'+esc(u.name)+'" data-d="'+d+'"':' disabled')+'>'+esc(shortShift(s))+'</button></td>'; }).join('')+'</tr>';
    })+'</table></div>';
    if(!D.crew.length) html+=emptyBox('В графике пока никого','Шеф и су-шефы и повара из «Сотрудников» попадают сюда сами');
    html+='<div class="tm-legend"><span><i style="background:rgba(255,196,84,.5)"></i>утро</span><span><i style="background:rgba(70,200,170,.5)"></i>день</span><span><i style="background:rgba(120,150,255,.55)"></i>вечер</span><span><i style="background:rgba(170,120,255,.55)"></i>ночь</span><span><i style="background:rgba(255,129,46,.6)"></i>двойная 7–00</span><span><i style="background:#5b4590"></i>отпуск</span><span><i style="background:#7a3a40"></i>больничный</span></div>';
    if(mgr) html+='<div class="edit-info">Нажми на клетку — выбери смену. Нажми на имя — цех, должность, цикл 4/2 и 5/2, отпуск, увольнение.</div>';
  }else{
    var all=days(p.from,p.to), h1=all.slice(0,15), h2=all.slice(15);
    var crew=D.all?D.crew:D.crew.filter(function(u){ return u.name===me().name; });
    var fines={}; (D.fines||[]).forEach(function(f){ fines[f.user]=(fines[f.user]||0)+Number(f.amount||0); });
    var sumOf=function(u,list){ return list.reduce(function(s,d){ return s+markVal(markOf(D,u,d).v); },0); };
    var totals={}; crew.forEach(function(u){ totals[u.name]=sumOf(u.name,all); });
    var half=function(list,last){
      return '<div class="tm-wrap" tabindex="0"><table class="tm">'+headRow(list, '<th class="dh sum"><b>Дни</b>2 нед.</th>'+(last?'<th class="dh sum all"><b>Всего</b>месяц</th>':''))+grpRows(crew, list.length+(last?2:1), function(u){
        return '<tr>'+nameCell(u, D.all?'person':'')+list.map(function(d){ var m=markOf(D,u.name,d), ed=mgr&&d<=td;
          return '<td><button class="c '+markCls(m.v)+(m.auto&&m.v?' auto':'')+(d===td?' td':'')+(swapOf(D,u.name,d)?' sw':'')+(subOf(D,u.name,d)||subBy(D,u.name,d)?' sub':'')+'"'+(ed?' data-tm="mark" data-u="'+esc(u.name)+'" data-d="'+d+'"':' disabled')+'>'+esc(markTxt(m.v))+(swapOf(D,u.name,d)?'<i class="tm-sw">'+esc(SW_TXT[swapOf(D,u.name,d)]||swapOf(D,u.name,d))+'</i>':'')+(subOf(D,u.name,d)||subBy(D,u.name,d)?'<i class="tm-sub" aria-label="замена"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10a8 8 0 0 1 14.3-4.3L20 8"/><path d="M20 3v5h-5"/><path d="M20 14a8 8 0 0 1-14.3 4.3L4 16"/><path d="M4 21v-5h5"/></svg></i>':'')+'</button></td>'; }).join('')+
          (function(v){ return '<td class="tot'+(v?'':' zero')+'"><span>'+fmt(v)+'</span></td>'; })(sumOf(u.name,list))+
          (last?'<td class="tot all'+(totals[u.name]?'':' zero')+'">'+'<span>'+fmt(totals[u.name])+'</span>'+(fines[u.name]?'<small>−'+fines[u.name].toLocaleString('ru-RU')+'</small>':'')+'</td>':'')+'</tr>';
      })+'</table></div>';
    };
    if(!D.all && crew.length) html+='<div class="ck-prog"><svg aria-hidden="true" viewBox="0 0 860 800" fill="none" stroke="#FF812E" stroke-width="17"><circle cx="305" cy="196" r="176"/><circle cx="544" cy="189" r="176"/><circle cx="192" cy="406" r="176"/><circle cx="669" cy="392" r="176"/><circle cx="320" cy="615" r="176"/><circle cx="557" cy="603" r="176"/></svg>Отработано за месяц: <b>'+fmt(totals[me().name]||0)+' '+plural(Math.round(totals[me().name]||0),'смена','смены','смен')+'</b></div>';
    html+='<div class="tm-half">1 – 15</div>'+half(h1,false)+'<div class="tm-half">16 – '+all.length+'</div>'+half(h2,true);
    if(!crew.length) html+=emptyBox('Тебя нет в табеле','Попроси шефа добавить тебя в график');
    html+='<div class="tm-legend"><span><b style="color:#5fe08a">+</b> смена</span><span><b style="color:#ffb27a">++</b> двойная</span><span><b>−</b> не работал</span><span><b style="color:#aebdff">0,5</b> часть смены</span><span><b style="color:#d2b4ff">отп</b> отпуск</span><span><b style="color:#ff9fa6">бол</b> больничный</span><span class="tm-note">бледные — по графику, ещё не подтверждены</span></div>';
    if(mgr) html+='<div class="edit-info">Табель сам ставит «+» по графику. Поправь, если было иначе: нажми на клетку. Нажми на имя — штрафы.</div>';
    if(D.all) html+='<button class="btn primary" data-tm="xlsx" style="width:100%;margin-top:14px">'+ic('log')+'Выгрузить табель в Excel</button>';
  }
  // перерисовка после нажатия не должна сбивать прокрутку: запоминаем, где был экран
  var view=t.tab+'|'+period().from, same=t._view===view;
  var old=same?Array.prototype.map.call(document.querySelectorAll('.tm-wrap'),function(x){ return [x.scrollLeft,x.scrollTop]; }):null, y=window.scrollY;
  $('root').innerHTML=html+'</main>';
  bind();
  t._view=view;
  var wraps=document.querySelectorAll('.tm-wrap');
  // шапку с числами двигаем вслед за прокруткой рамки: sticky у ячеек таблицы на iPhone не держится
  wraps.forEach(function(w){ var hs=w.querySelectorAll('tr:first-child>th'), tb=w.querySelector('table');
    function pin(){ if(!hs.length||!w.isConnected) return;
      var nav=document.querySelector('.navbar'), top=nav?nav.getBoundingClientRect().bottom:0, r=w.getBoundingClientRect(), hh=hs[0].offsetHeight;
      var y=Math.max(0, Math.min(top-r.top, tb.offsetHeight-hh*2));
      for(var i=0;i<hs.length;i++) hs[i].style.transform=y>0?'translateY('+y+'px)':''; }
    w._pin=pin; pin(); });
  if(!window._tmPin){ window._tmPin=true; window.addEventListener('scroll', function(){ document.querySelectorAll('.tm-wrap').forEach(function(w){ if(w._pin) w._pin(); }); }, {passive:true}); }
  if(old && old.length===wraps.length){ wraps.forEach(function(x,i){ x.scrollLeft=old[i][0]; }); window.scrollTo(0,y); wraps.forEach(function(x){ x._pin(); }); return; }
  wraps.forEach(function(w){ var c=w.querySelector('.c.td'); if(c) w.scrollLeft=Math.max(0,c.parentNode.offsetLeft-150); });
}
function bind(){
  document.querySelectorAll('[data-tm]').forEach(function(b){ b.onclick=function(){
    var t=T(), a=b.getAttribute('data-tm'), u=b.getAttribute('data-u'), d=b.getAttribute('data-d');
    if(a==='tab'){ t.tab=b.getAttribute('data-v'); renderTeam(); }
    else if(a==='prev'||a==='next'){ var n=a==='prev'?-1:1;
      var pm=t.month.split('-'), dd=new Date(+pm[0],+pm[1]-1+n,1); t.month=ds(dd).slice(0,7);
      renderTeam(); }
    else if(a==='cell') shiftSheet(u,d);
    else if(a==='row') personMenu(u);
    else if(a==='addp') addPersonSheet();
    else if(a==='imp') importSheet();
    else if(a==='mark') markSheet(u,d);
    else if(a==='person') personSheet(u);
    else if(a==='copy') copyPrev();
    else if(a==='more') moreSheet();
    else if(a==='xlsx') exportXlsx();
  }; });
}

// ---------- шторки ----------
function shiftSheet(u,d){
  var D=T().data, cur=D.sched[u+'|'+d]||'', dt=pd(d);
  var opts=(D.shifts||[]).concat(['вых','отп','бол']);
  sheet('<div class="tm-panel"><h2>'+esc(u)+'</h2><div class="sub2">'+WD[dt.getDay()]+', '+dt.getDate()+' '+MON_G[dt.getMonth()]+'</div>'+
    '<div class="tm-chips">'+opts.map(function(s){ return '<button data-s="'+esc(s)+'" class="'+shiftCls(s)+' '+(s===cur?'sel':'')+'">'+esc(s==='вых'?'Выходной':s==='отп'?'Отпуск':s==='бол'?'Больничный':shortShift(s))+(isDouble(s)?'<small>двойная</small>':'')+'</button>'; }).join('')+'</div>'+
    '<div class="field"><label>Своё время</label><div class="two"><input class="inp" id="tm_own" placeholder="Например, 9:00-21:00" value="'+esc(cur&&opts.indexOf(cur)<0?cur:'')+'"><button class="btn ghost" id="tm_ownOk" style="flex:0 0 auto">OK</button></div></div>'+
    '<div class="actions"><button class="btn ghost" data-x>Закрыть</button>'+(cur?'<button class="btn danger" id="tm_clr">Очистить</button>':'')+'</div></div>', function(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelectorAll('[data-s]').forEach(function(x){ x.onclick=function(){ closeSheet(); setSched(u,d,x.getAttribute('data-s')); renderTeam(); }; });
    ov.querySelector('#tm_ownOk').onclick=function(){ var v=Core.shiftOk_(ov.querySelector('#tm_own').value); if(!v){ toast('Пиши так: 9:00-21:00'); return; } closeSheet(); setSched(u,d,v); renderTeam(); };
    var c=ov.querySelector('#tm_clr'); if(c) c.onclick=function(){ closeSheet(); setSched(u,d,''); renderTeam(); };
  });
}
function moreSheet(){
  var adm=isAdmin();
  sheet('<div class="tm-panel"><h2>Действия</h2><div class="sub2">'+esc(MON[+T().month.split('-')[1]-1])+'</div><div class="tm-menu">'+
    '<button class="btn ghost" data-a="copy">Продолжить с прошлого месяца</button>'+
    (adm?'<button class="btn ghost" data-a="addp">Добавить сотрудника</button><button class="btn ghost" data-a="imp">Загрузить график текстом</button>':'')+
    '</div><div class="actions"><button class="btn ghost" data-x>Закрыть</button></div></div>', function(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelectorAll('[data-a]').forEach(function(b){ b.onclick=function(){ var a=b.getAttribute('data-a'); closeSheet();
      if(a==='copy') copyPrev(); else if(a==='addp') addPersonSheet(); else if(a==='imp') importSheet(); }; });
  });
}
function crewOf(u){ return (T().data.crew||[]).filter(function(x){ return x.name===u; })[0]||{name:u}; }
function staffSaved(msg){ toast(msg); T().data=null; T().key=''; state.staff=null; if(typeof loginState!=='undefined') loginState.users=null; renderTeam(); }
var TEAM_OPTS=[['Су-шеф','Су-шеф'],['ГЦ','ГЦ'],['ХЦ','ХЦ'],['Помощник','Помощник'],['Шеф','Шеф'],['нет','Не в графике']];
function personMenu(u){
  var c=crewOf(u), adm=isAdmin(), f={team:c.team, post:c.post||''};
  function body(){
    return '<div class="tm-panel"><h2>'+esc(u)+'</h2><div class="sub2">'+esc(c.fired?'уволен':(c.post||c.team||''))+'</div>'+
      '<div class="tm-menu"><button class="btn primary" id="tm_cyc">Заполнить график по циклу</button><button class="btn ghost" id="tm_vac">Отпуск / больничный</button></div>'+
      (adm&&!c.fired?'<div class="field"><label>Цех / группа</label><div class="tm-chips">'+TEAM_OPTS.map(function(x){ return '<button data-g="'+x[0]+'" class="'+(f.team===x[0]?'sel':'')+'">'+x[1]+'</button>'; }).join('')+'</div></div>'+
        '<div class="field"><label>Должность</label><input class="inp" id="tm_post" maxlength="40" placeholder="Повар хц, Бригадир…" value="'+esc(f.post)+'"></div>'+
        '<div class="actions"><button class="btn ghost" data-x>Закрыть</button><button class="btn primary" id="tm_psave">Сохранить</button></div>'+
        '<button class="btn danger" id="tm_fire" style="width:100%;margin-top:10px">Уволить</button>'
      :'<div class="actions"><button class="btn ghost" data-x>Закрыть</button></div>')+'</div>';
  }
  function bindP(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelector('#tm_cyc').onclick=function(){ closeSheet(); cycleSheet(u); };
    ov.querySelector('#tm_vac').onclick=function(){ closeSheet(); vacSheet(u); };
    ov.querySelectorAll('[data-g]').forEach(function(b){ b.onclick=function(){ f.team=b.getAttribute('data-g'); f.post=ov.querySelector('#tm_post').value; ov.querySelector('.sheet').innerHTML=body(); bindP(ov); }; });
    var sv=ov.querySelector('#tm_psave'); if(sv) sv.onclick=function(){
      f.post=ov.querySelector('#tm_post').value.trim(); sv.disabled=true; sv.textContent='Сохраняю…';
      api('saveStaff',{orig:u,name:u,role:c.role||'cook',pin:'',active:true,post:f.post,team:f.team}).then(function(){ closeSheet(); staffSaved('Сохранено'); })
        .catch(function(e){ sv.disabled=false; sv.textContent='Сохранить'; toast(e.message); });
    };
    var fr=ov.querySelector('#tm_fire'); if(fr) fr.onclick=function(){
      closeSheet();
      confirmSheet('Уволить '+u+'?', 'Вход в приложение закроется сразу. В графике и табеле за прошлые месяцы человек останется. Вернуть можно в «Сотрудниках».', 'Уволить', true, function(){
        api('saveStaff',{orig:u,name:u,role:c.role||'cook',pin:'',active:false}).then(function(){ staffSaved(u+' уволен'); }).catch(function(e){ toast(e.message); });
      });
    };
  }
  sheet(body(), bindP);
}
function vacSheet(u){
  var f={kind:'отп', from:today(), to:add(today(),13)};
  function body(){
    return '<div class="tm-panel"><h2>'+esc(u)+'</h2><div class="sub2">Отпуск или больничный в графике и табеле</div>'+
      '<div class="tm-chips"><button data-k="отп" class="'+(f.kind==='отп'?'sel':'')+'">Отпуск</button><button data-k="бол" class="'+(f.kind==='бол'?'sel':'')+'">Больничный</button></div>'+
      '<div class="field"><label>С</label><input class="inp" type="date" id="tm_vf" value="'+f.from+'"></div>'+
      '<div class="field"><label>По (включительно)</label><input class="inp" type="date" id="tm_vt" value="'+f.to+'"></div>'+
      '<div class="actions"><button class="btn ghost" data-x>Отмена</button><button class="btn primary" id="tm_vgo">Отметить</button></div></div>';
  }
  function bindV(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelectorAll('[data-k]').forEach(function(b){ b.onclick=function(){ f.kind=b.getAttribute('data-k'); f.from=ov.querySelector('#tm_vf').value||f.from; f.to=ov.querySelector('#tm_vt').value||f.to; ov.querySelector('.sheet').innerHTML=body(); bindV(ov); }; });
    ov.querySelector('#tm_vgo').onclick=function(){
      var a=ov.querySelector('#tm_vf').value, b=ov.querySelector('#tm_vt').value;
      if(!a||!b||b<a){ toast('Проверь даты'); return; }
      var list=days(a,b); if(list.length>92){ toast('Больше 3 месяцев за раз нельзя'); return; }
      closeSheet(); var D=T().data;
      list.forEach(function(d){ D.sched[u+'|'+d]=f.kind; tQ.push({a:'sched',date:d,user:u,shift:f.kind}); });
      tSeq++; flush(); renderTeam(); toast((f.kind==='отп'?'Отпуск':'Больничный')+': '+list.length+' '+plural(list.length,'день','дня','дней'));
    };
  }
  sheet(body(), bindV);
}
function addPersonSheet(){
  var f={team:'ГЦ'};
  function body(){
    return '<div class="tm-panel"><h2>Новый сотрудник</h2><div class="sub2">Появится в графике, табеле и сможет входить в приложение</div>'+
      '<div class="field"><label>Имя и фамилия</label><input class="inp" id="tm_nn" maxlength="40" placeholder="Например, Айгерим Садыкова" value="'+esc(f.name||'')+'"></div>'+
      '<div class="field"><label>Цех / группа</label><div class="tm-chips">'+TEAM_OPTS.slice(0,4).map(function(x){ return '<button data-g="'+x[0]+'" class="'+(f.team===x[0]?'sel':'')+'">'+x[1]+'</button>'; }).join('')+'</div></div>'+
      '<div class="field"><label>Должность</label><input class="inp" id="tm_np" maxlength="40" placeholder="Повар хц" value="'+esc(f.post||'')+'"></div>'+
      '<div class="field"><label>PIN для входа</label><input class="inp" id="tm_npin" inputmode="numeric" maxlength="8" placeholder="4–8 цифр" value="'+esc(f.pin||'')+'"></div>'+
      '<div class="actions"><button class="btn ghost" data-x>Отмена</button><button class="btn primary" id="tm_nsave">Добавить</button></div></div>';
  }
  function keep(ov){ f.name=ov.querySelector('#tm_nn').value; f.post=ov.querySelector('#tm_np').value; f.pin=ov.querySelector('#tm_npin').value.replace(/\D/g,''); }
  function bindA(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelectorAll('[data-g]').forEach(function(b){ b.onclick=function(){ keep(ov); f.team=b.getAttribute('data-g'); ov.querySelector('.sheet').innerHTML=body(); bindA(ov); }; });
    ov.querySelector('#tm_nsave').onclick=function(){
      keep(ov); var nm=(f.name||'').trim();
      if(!nm){ toast('Впиши имя'); return; } if(!/^\d{4,8}$/.test(f.pin||'')){ toast('PIN — от 4 до 8 цифр'); return; }
      var btn=this; btn.disabled=true; btn.textContent='Добавляю…';
      api('saveStaff',{orig:'',name:nm,role:f.team==='Су-шеф'?'sous':'cook',pin:f.pin,active:true,post:(f.post||'').trim(),team:f.team}).then(function(){ closeSheet(); staffSaved('Добавлен: '+nm+' · PIN '+f.pin); })
        .catch(function(e){ btn.disabled=false; btn.textContent='Добавить'; toast(e.message); });
    };
    setTimeout(function(){ var n=ov.querySelector('#tm_nn'); if(n&&!f.name) n.focus(); },50);
  }
  sheet(body(), bindA);
}
// ---------- загрузка графика текстом (шеф) ----------
var POST_TEAM=[[/су.?шеф/i,'Су-шеф'],[/шеф/i,'Шеф'],[/помощ/i,'Помощник'],[/хц|холод/i,'ХЦ'],[/гц|горяч|бригадир|повар/i,'ГЦ']];
function teamFromPost(p){ for(var i=0;i<POST_TEAM.length;i++) if(POST_TEAM[i][0].test(p||'')) return POST_TEAM[i][1]; return 'ГЦ'; }
function parseSchedText(txt){
  var lines=String(txt||'').replace(/\r/g,'').split('\n'), start='', people=[], bad=[];
  lines.forEach(function(l){
    var raw=l; l=l.trim(); if(!l) return;
    var m=/^с\s+(\d{1,2})\.(\d{1,2})\.(\d{4})$/i.exec(l);
    if(m){ start=m[3]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[1]).slice(-2); return; }
    var parts=raw.indexOf('\t')>=0?raw.split('\t'):l.split('|');
    if(parts.length<2){ bad.push(l); return; }
    var name=parts[0].trim().replace(/\s+/g,' '), post=parts[1].trim();
    var cells=raw.indexOf('\t')>=0?parts.slice(2):(parts[2]||'').trim().split(/\s+/);
    if(!name) return;
    var sh=cells.map(function(c){ c=String(c||'').trim(); if(!c||c==='·'||c==='.') return ''; var v=Core.shiftOk_(c); if(v===null){ bad.push(name+': '+c); return ''; } return v; });
    people.push({name:name, post:post, team:teamFromPost(post), shifts:sh});
  });
  return {start:start, people:people, bad:bad};
}
function guessStaff(name, staff){
  var n=name.toLowerCase(), ex=staff.filter(function(s){ return s.name.toLowerCase()===n; })[0]; if(ex) return ex.name;
  var first=n.split(' ')[0], hit=staff.filter(function(s){ return s.name.toLowerCase().split(/[\s(]+/)[0]===first; });
  return hit.length===1?hit[0].name:'';
}
function importSheet(){
  sheet('<div class="tm-panel"><h2>Загрузить график текстом</h2><div class="sub2">Первая строка — «с 20.12.2026». Дальше по строке на человека: Имя | Должность | смены через пробел (7-19, 12-00, вых, отп, · — пусто). Можно вставить строки, скопированные из Excel.</div>'+
    '<div class="field"><textarea class="inp" id="tm_imp" rows="10" style="font-family:ui-monospace,monospace;font-size:12px" placeholder="с 20.12.2026&#10;Имя Фамилия | Повар гц | 7-19 вых 12-00 …"></textarea></div>'+
    '<div class="actions"><button class="btn ghost" data-x>Отмена</button><button class="btn primary" id="tm_impGo">Дальше</button></div></div>', function(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelector('#tm_impGo').onclick=function(){
      var r=parseSchedText(ov.querySelector('#tm_imp').value);
      if(!r.start){ toast('Первой строкой напиши дату: с 20.12.2026'); return; }
      if(!r.people.length){ toast('Не нашёл ни одной строки с людьми'); return; }
      var btn=this; btn.disabled=true; btn.textContent='Сверяю…';
      api('listStaff',{}).then(function(s){ closeSheet(); importMap(r, (s.staff||[]).filter(function(u){ return u.role==='admin'||u.role==='sous'||u.role==='cook'; })); })
        .catch(function(e){ btn.disabled=false; btn.textContent='Дальше'; toast(e.message); });
    };
  });
}
function importMap(r, staff){
  var end=add(r.start, Math.max.apply(null, r.people.map(function(p){ return p.shifts.length; }).concat([1]))-1);
  r.people.forEach(function(p){ p.to=guessStaff(p.name, staff); if(!p.to) p.to=p.shifts.some(Boolean)||p.team==='ХЦ'?'+new':'-skip'; });
  var opts=staff.map(function(s){ return s.name; });
  sheet('<div class="tm-panel"><h2>Кто есть кто</h2><div class="sub2">'+pd(r.start).getDate()+' '+MON_G[pd(r.start).getMonth()]+' – '+pd(end).getDate()+' '+MON_G[pd(end).getMonth()]+' · '+r.people.length+' чел.'+(r.bad.length?' · не понял: '+esc(r.bad.slice(0,3).join(', ')):'')+'</div>'+
    r.people.map(function(p,i){ var n=p.shifts.filter(Boolean).length;
      return '<div class="field"><label>'+esc(p.name)+' · '+esc(p.post)+' → '+esc(p.team)+' · смен: '+n+'</label><select class="inp" data-i="'+i+'">'+
        '<option value="+new"'+(p.to==='+new'?' selected':'')+'>Создать нового сотрудника</option><option value="-skip"'+(p.to==='-skip'?' selected':'')+'>Пропустить</option>'+
        opts.map(function(o){ return '<option value="'+esc(o)+'"'+(p.to===o?' selected':'')+'>Это: '+esc(o)+'</option>'; }).join('')+'</select></div>'; }).join('')+
    '<div class="field-hint tm-alert">Новым сотрудникам придумаю PIN и покажу список. Должность и цех у найденных обновятся. Смены в эти дни перезапишутся.</div>'+
    '<div class="actions"><button class="btn ghost" data-x>Отмена</button><button class="btn primary" id="tm_impOk">Загрузить</button></div></div>', function(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelectorAll('select[data-i]').forEach(function(s){ s.onchange=function(){ r.people[+s.getAttribute('data-i')].to=s.value; }; });
    ov.querySelector('#tm_impOk').onclick=function(){ var b=this; b.disabled=true; b.textContent='Загружаю…'; runImport(r, staff, b); };
  });
}
function runImport(r, staff, btn){
  var used={}, made=[], chain=Promise.resolve(), byName={};
  staff.forEach(function(s){ byName[s.name]=s; used[s.pin]=1; });
  function pin(){ for(var k=0;k<200;k++){ var p=String(1000+Math.floor(Math.random()*9000)); if(!used[p]){ used[p]=1; return p; } } return String(Date.now()).slice(-6); }
  r.people.forEach(function(p){
    if(p.to==='-skip') return;
    if(p.to==='+new'){ var pn=pin(); chain=chain.then(function(){ return api('saveStaff',{orig:'',name:p.name,role:p.team==='Су-шеф'?'sous':'cook',pin:pn,active:true,post:p.post,team:p.team}); }).then(function(){ p.user=p.name; made.push(p.name+' — PIN '+pn); }); return; }
    var s=byName[p.to]; p.user=p.to;
    if(s && (s.post!==p.post || s.team!==p.team)) chain=chain.then(function(){ return api('saveStaff',{orig:s.name,name:s.name,role:s.role,pin:'',active:true,post:p.post,team:p.team}); });
  });
  chain.then(function(){
    var ops=[]; r.people.forEach(function(p){ if(!p.user) return; p.shifts.forEach(function(sh,i){ if(sh) ops.push({a:'sched',date:add(r.start,i),user:p.user,shift:sh}); }); });
    var c=Promise.resolve(); for(var i=0;i<ops.length;i+=300) (function(part){ c=c.then(function(){ return api('teamOps',{from:r.start,to:r.start,ops:part}); }); })(ops.slice(i,i+300));
    return c.then(function(){ return ops.length; });
  }).then(function(n){
    closeSheet(); var t=T(); t.tab='sched'; t.month=add(r.start,1).slice(0,7); t.data=null; t.key=''; state.staff=null; if(typeof loginState!=='undefined') loginState.users=null;
    renderTeam(); toast('Загружено смен: '+n);
    if(made.length) setTimeout(function(){ sheet('<div class="tm-panel"><h2>Новые сотрудники</h2><div class="sub2">Запиши PIN и раздай. Поменять можно в «Сотрудниках».</div><div style="white-space:pre-line;font-size:15px;line-height:1.7;margin:12px 0">'+esc(made.join('\n'))+'</div><div class="actions"><button class="btn primary" data-x>Понятно</button></div></div>', function(ov){ ov.querySelector('[data-x]').onclick=closeSheet; }); }, 400);
  }).catch(function(e){ btn.disabled=false; btn.textContent='Загрузить'; toast(e.message); });
}
function cycleSheet(u){
  var D=T().data, me_=D.crew.filter(function(x){return x.name===u;})[0]||{}, f={shift:(D.shifts||[])[0], on:me_.team==='ХЦ'?4:5, off:2, from:(today().slice(0,7)===T().month?today():T().month+'-01'), weeks:4};
  function body(){
    return '<div class="tm-panel"><h2>'+esc(u)+'</h2><div class="sub2">Заполнить график по циклу</div>'+
      '<div class="field"><label>Смена</label><div class="tm-chips">'+(D.shifts||[]).map(function(s){ return '<button data-s="'+esc(s)+'" class="'+(s===f.shift?'sel':'')+'">'+esc(shortShift(s))+'</button>'; }).join('')+'</div></div>'+
      '<div class="field"><label>Цикл</label><div class="tm-chips tm-cycle">'+[[5,2],[4,2],[2,2],[6,1]].map(function(c){ return '<button data-c="'+c[0]+'/'+c[1]+'" class="'+(f.on===c[0]&&f.off===c[1]?'sel':'')+'">'+c[0]+'/'+c[1]+'</button>'; }).join('')+'</div></div>'+
      '<div class="field"><label>Первый рабочий день цикла</label><input class="inp" type="date" id="tm_from" value="'+f.from+'"></div>'+
      '<div class="field"><label>На сколько недель</label><div class="tm-chips">'+[2,4,8].map(function(w){ return '<button data-w="'+w+'" class="'+(f.weeks===w?'sel':'')+'">'+w+' нед.</button>'; }).join('')+'</div></div>'+
      '<div class="field-hint tm-alert">Уже заполненные дни в этом периоде перезапишутся.</div>'+
      '<div class="actions"><button class="btn ghost" data-x>Отмена</button><button class="btn primary" id="tm_go">Заполнить</button></div></div>';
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
  var t=T(), p=period(), from=add(p.from,-14), to=add(p.from,-1), len=days(p.from,p.to).length;
  toast('Копирую…');
  api('getTeam',{from:from,to:to}).then(function(r){
    var D=t.data, n=0;
    // повторяем последние 2 недели прошлого месяца на весь месяц
    D.crew.forEach(function(u){ for(var i=0;i<len;i++){ var src=r.sched[u.name+'|'+add(from,i%14)], d=add(p.from,i);
      if(src && !D.sched[u.name+'|'+d]){ D.sched[u.name+'|'+d]=src; tQ.push({a:'sched',date:d,user:u.name,shift:src}); n++; } } });
    if(n){ tSeq++; flush(); renderTeam(); toast('Скопировано смен: '+n+' (заполненные дни не трогал)'); } else toast('Нечего копировать: конец прошлого месяца пустой или всё уже заполнено');
  }).catch(function(e){ toast(e.message); });
}
function markSheet(u,d){
  var D=T().data, m=markOf(D,u,d), dt=pd(d), s=D.sched[u+'|'+d];
  var opts=[['+','Смена'],['++','Двойная'],['-','Не работал'],['0.5','0,5'],['0.7','0,7'],['1.5','1,5'],['отп','Отпуск'],['бол','Больничный']];
  sheet('<div class="tm-panel"><h2>'+esc(u)+'</h2><div class="sub2">'+WD[dt.getDay()]+', '+dt.getDate()+' '+MON_G[dt.getMonth()]+(s?' · по графику '+esc(s==='вых'?'выходной':s):' · в графике пусто')+'</div>'+
    '<div class="tm-chips">'+opts.map(function(o){ return '<button data-mk="'+o[0]+'" class="'+(!m.auto&&m.v===o[0]?'sel':'')+'">'+esc(o[0]==='-'?'−':o[0].replace('.',','))+'<small>'+o[1]+'</small></button>'; }).join('')+'</div>'+
    (function(){ var own=((D.crew||[]).filter(function(x){return x.name===u;})[0]||{}).team, cur=swapOf(D,u,d), list=['ГЦ','ХЦ'].filter(function(x){ return x!==own; });
      return '<div class="field"><label>Работал на другом цехе</label><div class="tm-chips tm-swc">'+list.map(function(x){ return '<button data-sw="'+x+'" class="'+(cur===x?'sel':'')+'">'+esc(x)+'<small>'+(x==='ГЦ'?'Горячий цех':'Холодный цех')+'</small></button>'; }).join('')+(cur?'<button data-sw="">Свой<small>Убрать отметку</small></button>':'')+'</div></div>'; })()+
    (function(){ var w=subOf(D,u,d), by=subBy(D,u,d);
      if(w) return '<div class="field"><label>Замена</label><div class="tm-subinfo">Вышел вместо <b>'+esc(w)+'</b></div><button class="btn ghost" id="tm_unsub" style="width:100%;margin-top:8px">Убрать замену</button></div>';
      if(by) return '<div class="field"><label>Замена</label><div class="tm-subinfo">Его заменил <b>'+esc(by)+'</b>. Убрать можно в клетке у '+esc(by)+'.</div></div>';
      var work=function(x){ var v=D.sched[x+'|'+d]; return v&&v!=='вых'&&v!=='отп'&&v!=='бол'; };
      var others=(D.crew||[]).filter(function(x){ return x.name!==u && !x.fired; }), on=others.filter(function(x){ return work(x.name); });
      var list=on.length?on:others;
      return '<div class="field"><label>Вышел на замену вместо</label><div class="tm-names">'+list.map(function(x){ return '<button data-sub="'+esc(x.name)+'">'+esc(x.name)+(work(x.name)?'<small>'+esc(D.sched[x.name+'|'+d])+'</small>':'')+'</button>'; }).join('')+'</div></div>'; })()+
    '<div class="field"><label>Другая доля смены</label><div class="two"><input class="inp" id="tm_part" inputmode="decimal" placeholder="Например, 0,3"><button class="btn ghost" id="tm_partOk" style="flex:0 0 auto">OK</button></div></div>'+
    '<div class="actions"><button class="btn ghost" data-x>Закрыть</button>'+(!m.auto?'<button class="btn ghost" id="tm_auto">Как по графику</button>':'')+'</div></div>', function(ov){
    ov.querySelector('[data-x]').onclick=closeSheet;
    ov.querySelectorAll('[data-sub]').forEach(function(x){ x.onclick=function(e){ e.stopPropagation(); var w=x.getAttribute('data-sub'); closeSheet(); setSub(u,d,w); renderTeam(); toast(u+' вышел вместо '+w); }; });
    var us=ov.querySelector('#tm_unsub'); if(us) us.onclick=function(){ closeSheet(); setSub(u,d,''); renderTeam(); toast('Замена убрана — проверь отметки у обоих'); };
    ov.querySelectorAll('[data-sw]').forEach(function(x){ x.onclick=function(e){ e.stopPropagation(); var v=x.getAttribute('data-sw'); closeSheet(); setSwap(u,d,v===swapOf(D,u,d)?'':v); renderTeam(); toast(v?u+' — на '+v+' '+dt.getDate()+' '+MON_G[dt.getMonth()]:'Отметка цеха убрана'); }; });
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
  sheet('<div class="tm-panel"><h2>'+esc(u)+'</h2><div class="sub2">'+MON[pd(p.from).getMonth()]+': отработано <b>'+fmt(total)+'</b>'+(sum?' · штрафы <b>'+sum.toLocaleString('ru-RU')+' ₸</b>':'')+'</div>'+
    '<div class="sec-title"><span>Штрафы</span><span>'+list.length+'</span></div>'+
    (list.length?list.map(function(f){ return '<div class="tm-fine"><span>'+esc(f.reason||'без причины')+'<small>'+pd(f.date).getDate()+' '+MON_G[pd(f.date).getMonth()]+(f.by?' · '+esc(f.by):'')+'</small></span><b>'+Number(f.amount).toLocaleString('ru-RU')+' ₸'+(mgr?' <button data-rf="'+esc(f.id)+'" aria-label="Убрать">×</button>':'')+'</b></div>'; }).join(''):'<div class="field-hint">Штрафов нет</div>')+
    (mgr?'<div class="field" style="margin-top:14px"><label>Новый штраф</label><div class="two"><input class="inp" id="tm_am" inputmode="numeric" placeholder="Сумма, ₸"><input class="inp" id="tm_rs" placeholder="За что"></div></div>':'')+
    '<div class="actions"><button class="btn ghost" data-x>Закрыть</button>'+(mgr?'<button class="btn primary" id="tm_fine">Записать штраф</button>':'')+'</div></div>', function(ov){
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
      if(typeof c==='object'&&c.f) x+='<c r="'+ref+'"'+s+'><f>'+xesc(c.f)+'</f>'+(typeof c.cv==='number'?'<v>'+c.cv+'</v>':'')+'</c>';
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
    var rngRef={}, cvRef={};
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
            c.push(m==='++'?{v:'++',s:4}:m==='-'?{v:'-',s:5}:m==='+'?{v:'+',s:2}:m==='отп'||m==='бол'?{v:m,s:10}:m&&isFinite(n)?{v:n,s:10}:{v:'',s:2}); }
          else { var s=D.sched[u.name+'|'+d]||''; c.push(s==='вых'?{v:'вых',s:5}:s==='отп'||s==='бол'?{v:s,s:10}:{v:s,s:isDouble(s)?4:2}); }
        }
        if(kind==='tabel'){ var rg=firstC+r+':'+lastC+r, hv=0, ho=0, hb=0;
          list.forEach(function(d){ var m=markOf(D,u.name,d).v, n=Number(m); if(m==='+') hv+=1; else if(m==='++') hv+=2; else if(m==='отп') ho++; else if(m==='бол') hb++; else if(m&&isFinite(n)) hv+=n; });
          hv=Math.round(hv*100)/100; (cvRef[u.name]=cvRef[u.name]||{d:0,o:0,b:0}); cvRef[u.name].d+=hv; cvRef[u.name].o+=ho; cvRef[u.name].b+=hb;
          c.push({f:'COUNTIF('+rg+',"+")+2*COUNTIF('+rg+',"++")+SUM('+rg+')',s:6,cv:hv}); (totRef[u.name]=totRef[u.name]||[]).push(totC+r); (rngRef[u.name]=rngRef[u.name]||[]).push(rg); }
        rows.push({c:c,h:17});
      });
      rows.push(null);
    });
    return {rows:rows, tot:totRef, rng:rngRef, cv:cvRef};
  }
  var tab=grid('tabel');
  var swList=function(n){ var by={}, out=[];
    all.forEach(function(d){ var t=swapOf(D,n,d); if(t) (by[t]=by[t]||[]).push(pd(d).getDate()); });
    Object.keys(by).forEach(function(t){ out.push('на '+t+': '+by[t].join(', ')); });
    all.forEach(function(d){ var w=subOf(D,n,d), b=subBy(D,n,d), dd=pd(d).getDate()+'.'+mp[1];
      if(w) out.push(dd+' вышел вместо '+w); if(b) out.push(dd+' вместо него вышел '+b); });
    return out.join('; '); };
  // итоговые дни за месяц — блоком под двумя половинами, на том же листе
  tab.rows.push({c:[{v:'Итого за месяц · '+title,s:7}],h:22});
  tab.rows.push({c:['ФИО','Должность','Дни','Отп.','Бол.','Цех / замены'].map(function(v){ return {v:v,s:1}; }),h:18});
  D.crew.forEach(function(u){
    var rg=tab.rng[u.name]||[], cv=tab.cv[u.name]||{d:0,o:0,b:0}, cnt=function(k,val){ return {f:rg.map(function(x){ return 'COUNTIF('+x+',"'+k+'")'; }).join('+')||'0',s:2,cv:val}; };
    tab.rows.push({c:[{v:u.name,s:3},{v:u.post||u.team,s:9},{f:(tab.tot[u.name]||[]).join('+')||'0',s:6,cv:Math.round(cv.d*100)/100},cnt('отп',cv.o),cnt('бол',cv.b),{v:swList(u.name),s:9}],h:17});
  });
  var w=[24,14].concat(Array(NC).fill(5.4)), files=[
    ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+[1].map(function(i){ return '<Override PartName="/xl/worksheets/sheet'+i+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('')+'</Types>'],
    ['_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Табель" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>'],
    ['xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+[1].map(function(i){ return '<Relationship Id="rId'+i+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+i+'.xml"/>'; }).join('')+'<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml',STYLES],
    ['xl/worksheets/sheet1.xml',sheetXml(tab.rows, w.concat([7]), [2,4])]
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
function todayBadge(s){
  if(!s) return ic('chev');
  return '<span class="tm-today'+(s==='вых'?' off':'')+'"><small>Сегодня</small>'+esc(s==='вых'?'выходной':shortShift(s))+'</span>';
}
function teamEntryHtml(){
  var td=today(), D=state.team&&state.team.data, s, known=false, c=state.teamToday;
  if(D && D.sched && D.from<=td && D.to>=td){ s=D.sched[me().name+'|'+td]||''; known=true; }
  else if(c && c.d===td && c.u===me().name){ s=c.s; known=true; }
  if(!known && !(c && c.loading===td)){
    // смена на сегодня подгружается сама, без захода в график
    state.teamToday={d:td, u:me().name, loading:td};
    api('getTeam',{from:td,to:td}).then(function(r){
      var v=(r.sched||{})[me().name+'|'+td]||''; state.teamToday={d:td, u:me().name, s:v};
      var b=document.querySelector('.tm-entry[data-sh="team"]'); if(b){ var o=b.lastElementChild; if(o) o.outerHTML=todayBadge(v); }
    }).catch(function(){ state.teamToday=null; });
  }
  return '<button class="tm-entry" data-sh="team">'+ic('team')+'<span><b>График и табель</b><small>'+(isMgr()?'Смены кухни и отработанные дни':'Мои смены и отработанные дни')+'</small></span>'+todayBadge(s||'')+'</button>';
}
window.renderTeam=renderTeam; window.teamEntryHtml=teamEntryHtml; window.teamBuildXlsx=buildXlsx;
})();
