import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,apply,spaced} from '../src/sim/world'
import {step} from '../src/sim/step'
import {cell,DAY,pos,land,stats} from '../src/sim/model'
import {indexFor} from '../src/sim/paths'
test('seeds and continuation from a structured clone are deterministic',()=>{
 const w=createWorld()
 assert.deepEqual(w,createWorld())
 assert.notDeepEqual(w.tiles,createWorld(3).tiles)
 for(let i=0;i<580;i++)step(w)
 const copy=structuredClone(w)
 for(let i=0;i<270;i++){step(w);step(copy)}
 assert.deepEqual(w,copy)
})
test('independent economies grow, feed people and build without input',()=>{
 const w=createWorld()
 for(let i=0;i<DAY*42;i++)step(w)
 for(const n of w.nations){
  const {pop,capacity}=stats(w,n)
  console.log(n.name,pop,capacity,n.food,n.wood,n.stone)
  assert.ok(pop>16&&capacity>20&&n.output>100&&n.science>0&&n.culture>0)
 }
 assert.ok(w.people.some(a=>a.hunger<30&&a.age>DAY*42))
})
test('commands protect occupied cells and account for construction costs',()=>{
 const w=createWorld(),n=w.nations[0],x=n.x,y=n.y
 assert.ok(apply(w,{type:'paint',terrain:0,radius:0,x,y}))
 assert.ok(land(w.tiles[cell(x,y)]))
 const i=indexFor(w).districts[0].open.find(i=>spaced(w,pos(i)))!
 assert.equal(apply(w,{type:'build',kind:'house',...pos(i)}),'')
 assert.equal(n.wood,24)
 assert.ok(apply(w,{type:'build',kind:'house',...pos(i)}))
 assert.equal(apply(w,{type:'add',x,y}),'')
 assert.equal(w.people.length,43)
})
