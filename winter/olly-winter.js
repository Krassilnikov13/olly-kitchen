(function(global){
'use strict'

function draw(g,w,h,images,t,progress,still){
const [photo,logo]=images,unit=Math.min(w,h*.65),scale=Math.max(w/900,h/1409),cx=w*.5,cy=h*.49
g.save();g.fillStyle='#00100e';g.fillRect(0,0,w,h)
const sc=scale*1.16, dy=(h-1409*sc)/2+(still?0:Math.sin(t*.22)*(1409*sc-h)*.42), dx=(w-900*sc)/2+(still?0:Math.cos(t*.17)*(900*sc-w)*.3)
g.drawImage(photo,dx,dy,900*sc,1409*sc)
{/* как в обычной заставке: нейтральное затемнение, к краям темнее, без цветной дымки */
let v=g.createRadialGradient(0,0,0,0,0,1);v.addColorStop(0,'rgba(11,11,12,.5)');v.addColorStop(.5,'rgba(11,11,12,.72)');v.addColorStop(.8,'rgba(11,11,12,.93)');v.addColorStop(1,'rgba(11,11,12,1)')
g.save();g.translate(cx,h*.48);g.scale(w*.78,h*.56);g.fillStyle=v;g.fillRect(-2,-2,4,4);g.restore()}

function glow(x,y,r,a,c){let f=g.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,'rgba('+c+','+a+')');f.addColorStop(.32,'rgba('+c+','+a*.42+')');f.addColorStop(1,'rgba('+c+',0)');g.fillStyle=f;g.fillRect(x-r,y-r,2*r,2*r)}
g.globalCompositeOperation='screen'
// Two strands of warm micro LEDs, with a travelling pulse.
for(let side=0;side<2;side++){
 const at=v=>{
  const d=.038+.029*Math.cos(4.7*Math.PI*v+side*2.4)+.012*Math.sin(10*Math.PI*v+side)+.185*Math.exp(-v*22)+.106*Math.exp(-(1-v)*18)
  return [side?w-unit*d:unit*d,h*v]
 }
 g.globalCompositeOperation='source-over'
 g.beginPath()
 for(let j=0;j<=200;j++){const p=at(j/200);j?g.lineTo(...p):g.moveTo(...p)}
 g.lineWidth=unit*.0032;g.strokeStyle='rgba(214,164,98,.78)';g.stroke()
 g.globalCompositeOperation='screen'
 for(let j=0;j<26;j++){
  const v=(j+.36+.21*side+.075*Math.sin(j*32.2))/26
  const [x,y]=at(v),phase=t*Math.PI*.8-v*11.8+side*2.4
  const p=.25+.65*(.5+.5*Math.cos(phase))**3+.10*Math.cos(4*t+j*4.9)
  const r=unit*(.0052+.0018*Math.sin(12.9*j+side)+.0022*p)
  glow(x,y,unit*.07,.5*p,'255,143,31')
  glow(x,y,r*5,.85*p,'255,166,43')
  glow(x,y,r*2,.95,'255,176,57')
  g.fillStyle='rgba(255,235,172,'+(.5+.5*p)+')'
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
 }
}
const ease=x=>1-(1-Math.min(1,Math.max(0,x)))**3
// Pendulum rotating about the suspension point slightly above the viewport.
const length=cy-unit*.118+h*.03
const theta=still?0:(.066+.047*Math.exp(-t*.8))*Math.cos(t*2*Math.PI/2.5)
const radius=unit*.213, k=radius/454
const x=cx-length*Math.sin(theta), y=length*Math.cos(theta)-h*.03
glow(x,y,.37*unit,.22+.05*Math.sin(t*2.51),'42,211,145')
g.globalCompositeOperation='source-over'
g.save()
g.translate(cx,-h*.03);g.rotate(theta);g.translate(0,length)
const end=-578*k
g.strokeStyle='#bc8645';g.lineWidth=unit*.004;g.beginPath();g.moveTo(0,-length);g.lineTo(0,end);g.stroke()
g.strokeStyle='#ffe3a4';g.lineWidth=unit*.0013;g.beginPath();g.moveTo(-unit*.0007,-length);g.lineTo(-unit*.0007,end);g.stroke()
g.scale(k,k);g.translate(-627,-658)
g.save();g.beginPath()
g.moveTo(541,202);g.lineTo(552,143);g.quadraticCurveTo(556,126,605,126);g.arc(627,108,31,2.45,7.04);g.quadraticCurveTo(697,126,700,147);g.lineTo(713,201)
g.bezierCurveTo(910,224,1076,429,1074,656)
g.bezierCurveTo(1074,914,877,1126,620,1126)
g.bezierCurveTo(368,1126,163,917,163,657)
g.bezierCurveTo(163,428,343,227,541,202);g.closePath()
g.moveTo(653,108);g.arc(627,108,26,0,Math.PI*2)
g.clip('evenodd')
g.drawImage(logo,0,0,1254,1254)
g.globalCompositeOperation='screen'
glow(382+theta*510,337-theta*485,120,.28,'213,255,247')
glow(925-theta*520,916+theta*480,115,.16,'117,255,213')
g.restore()
g.globalCompositeOperation='screen'
const flare=Math.pow(Math.max(0,Math.sin(t*2.51+.1)),5)
glow(580,144,62,.68*flare,'255,220,148')
glow(1008,891,45,.7*flare,'144,255,218')
g.restore()
const word=still?1:ease((t-.18)/.6)
g.globalAlpha=word;g.font='bold '+unit*.084+'px -apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,"Liberation Sans",sans-serif'
const left=cx-g.measureText('Olly plus').width/2,base=cy+unit*(.231+.024*(1-word))
g.fillStyle='#fafafa';g.fillText('Olly ',left,base);g.fillStyle='#80E6CC';g.fillText('plus',left+g.measureText('Olly ').width,base)
{const sub='\u041a\u0423\u0425\u041d\u042f \u00b7 \u0422\u0415\u0425\u041a\u0410\u0420\u0422\u042b \u00b7 \u0421\u041c\u0415\u041d\u0410',fs=unit*.03,sp=fs*.14;g.font='600 '+fs+'px -apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,"Liberation Sans",sans-serif'
let tw=0;for(const ch of sub)tw+=g.measureText(ch).width+sp;tw-=sp;let sx=cx-tw/2;g.fillStyle='rgba(255,255,255,.66)'
for(const ch of sub){g.fillText(ch,sx,base+unit*.062);sx+=g.measureText(ch).width+sp}}
g.globalAlpha=still?1:ease((t-.34)/.53)
const width=.36*unit,height=Math.max(3,.008*unit),ty=cy+.352*unit
g.beginPath();g.roundRect(cx-width/2,ty,width,height,height/2);g.clip();g.fillStyle='#ffffff35';g.fillRect(0,ty,w,height)
g.fillStyle='#80E6CC'
if(progress==null){let a=still?.5:(.5-.5*Math.cos(t*3));g.fillRect(cx-width/2+a*width*.68,ty,width*.32,height)}
else g.fillRect(cx-width/2,ty,width*Math.max(0,Math.min(progress,1)),height)
g.restore()
}
if(typeof document==='undefined'){module.exports=draw;return}
const base=new URL('.',document.currentScript.src)
global.startOllyWinter=function(){
const el=document.createElement('canvas'),g=el.getContext('2d'),motion=matchMedia('(prefers-reduced-motion: reduce)')
el.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:2147483646;background:#00100e;pointer-events:none;transition:opacity 240ms'
el.setAttribute('role','status');el.setAttribute('aria-label','\u0417\u0430\u0433\u0440\u0443\u0437\u043a\u0430 Olly plus')
document.body.appendChild(el)
let stopped=false,id,progress=null,images,first,last=-100
function resize(){let d=Math.min(2,devicePixelRatio||1);el.width=Math.round(el.clientWidth*d);el.height=Math.round(el.clientHeight*d);paint(performance.now())}
function paint(now){if(stopped||!images)return;draw(g,el.width,el.height,images,motion.matches?2:(now-first)/1000,progress,motion.matches)}
function tick(now){if(stopped)return;if(now-last>=32){paint(now);last=now}if(!motion.matches)id=requestAnimationFrame(tick)}
function restart(){cancelAnimationFrame(id);last=-100;tick(performance.now())}
function finish(){if(stopped)return;stopped=true;cancelAnimationFrame(id);removeEventListener('resize',resize);motion.removeEventListener('change',restart);el.style.opacity='0';if(motion.matches)el.remove();else setTimeout(()=>el.remove(),250)}
addEventListener('resize',resize);motion.addEventListener('change',restart)
Promise.all(['../splash-mosaic.jpg','ornament.webp'].map(file=>new Promise((ok,fail)=>{let im=new Image;im.onload=()=>ok(im);im.onerror=fail;im.src=new URL(file,base)}))).then(arr=>{if(stopped)return;images=arr;first=performance.now();resize();restart()}).catch(finish)
return {finish,progress(value){progress=value;if(motion.matches)paint(performance.now())}}
}
})(globalThis)
