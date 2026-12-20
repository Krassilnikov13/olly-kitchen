// Выполняется локально командой node tools/test-service.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const ctx = {}
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../apps-script/Code.gs'),'utf8'),ctx)
const core = ctx.Core
let data = {}
const db = {
  get: k => structuredClone(data[k]||[]),
  set: (k,v) => data[k]=structuredClone(v),
  add: (k,v) => (data[k]??=[]).push(structuredClone(v))
}
const chef={name:'Шеф',role:'admin'}, cook={name:'Повар',role:'cook'}, waiter={name:'Зал',role:'waiter'}
const p={card:{type:'dish',name:'Тест',tech:'Служебное',yield:400,special:true,pitch:'Презентация',guestIngredients:'Состав для гостя'},rows:[{name:'Внутренний продукт',net:15}]}
p.card.id=core.save(db,chef,p).id
assert(p.card.id)
core.save(db,chef,{card:{type:'pf',name:'Заготовка'},rows:[]})
const guest=()=>core.service(db,waiter).dishes
assert.equal(guest().length,1)
assert.deepEqual(Object.keys(guest()[0]).sort(),['id','name','halls','menuSection','photoId','special','guestIngredients','pitch'].sort())
assert(guest()[0].special && guest()[0].pitch===p.card.pitch)
assert(core.card(db,waiter,p.card.id).error)
assert(core.save(db,waiter,p).error)
assert.equal(core.index(db,waiter).cards.length,0)
assert(core.card(db,cook,p.card.id).card.special)
p.card.hideService=true
core.save(db,chef,p)
assert.equal(guest().length,0)
assert(core.card(db,cook,p.card.id).card)
p.card.hideService=false
p.card.special=false
core.save(db,chef,p)
assert.equal(guest()[0].special,false)
core.setDeleted(db,chef,p.card.id,true)
assert.equal(guest().length,0)
console.log('OK')
