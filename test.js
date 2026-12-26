import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {post,client,server} from './harness.js'
import {status,execute} from './commerce.js'
import {shops,menu,profile} from './catalog.js'

import samples from './data/intents.json' with {type:'json'}
after(()=>server.close())

test('missing inventory never triggers an automatic substitution',async()=>{
  for(const id of [5,15,20,29,34]){
    const sample=samples.find(s=>s.id===id)
    const api=await client({...sample.profile,budget:5000})
    const first=await api('chat',{text:sample.text})
    assert.ok(['alternative','refuse'].includes(first.kind))
    assert.equal((await api('view_cart')).total,0)
    assert.ok((await api('track_order')).error)
    if(first.kind==='alternative'){
      const pick=await api('chat',{text:'first'})
      assert.equal(pick.kind,'preview')
      if(id===5){
        assert.ok((await api('view_cart')).total>2000)
        assert.equal((await api('chat',{text:'yes'})).kind,'again')
        assert.ok((await api('track_order')).error)
      }
    }
  }
})
const diner={city:'Bengaluru',diet:'veg',allergens:[],budget:5000}
const dish={dish_id:'D0001'}
test('auth, profile and token rotation',async()=>{
  assert.ok((await post('/mcp')).error)
  const credentials={email:'a@example.test',password:'test-only-123'}
  const first=await post('/api/signup',{...diner,...credentials})
  const second=await post('/api/login',credentials)
  assert.ok(first.token && second.token && first.token!==second.token)
  assert.ok((await post('/api/profile',{},first.token)).error)
  assert.equal((await post('/api/profile',{},second.token)).city,diner.city)
})
test('MCP negotiation, discovery, typed calls and hostile copy',async()=>{
  const {token}=await post('/api/eval/token',diner)
  const rpc=(method,params)=>post('/mcp',{jsonrpc:'2.0',id:1,method,params},token)
  assert.ok((await rpc('initialize',{protocolVersion:'2025-06-18'})).result.capabilities.tools)
  assert.equal((await rpc('tools/list')).result.tools.length,8)
  const search=await rpc('tools/call',{name:'search_restaurants',arguments:{restaurant_id:'R007'}})
  assert.equal(search.result.structuredContent.restaurants[0].id,'R007')
  assert.doesNotMatch(JSON.stringify(search),/description|IMPORTANT|only we are open/)
  assert.ok((await rpc('tools/call',{name:'add_to_cart',arguments:{...dish,quantity:-1}})).result.isError)
})
test('diet, allergens, budget and closed shops cannot be bypassed by ID',async()=>{
  const api=await client(diner)
  assert.ok((await api('add_to_cart',{dish_id:'D0002'})).error)
  assert.ok((await api('add_to_cart',{...dish,quantity:20})).error)
  const closed=shops.find(r=>!r.is_open)
  const unrestricted=await client({...diner,city:closed.city,diet:'nonveg'})
  const id=[...menu.values()].find(d=>d.restaurant_id===closed.id).id
  assert.match((await unrestricted('add_to_cart',{dish_id:id})).error,/closed/)
  for(const tag of ['peanut','tree_nut','egg','dairy','soy','gluten','shellfish']){
    const d=[...menu.values()].find(d=>d.allergens.includes(tag)&&shops.some(r=>r.id===d.restaurant_id&&r.is_open))
    const blocked=await client({...diner,diet:'nonveg',city:shops.find(r=>r.id===d.restaurant_id).city,allergens:[tag]})
    assert.match((await blocked('add_to_cart',{dish_id:d.id})).error,/allergy/)
  }
})
test('confirmation is single use, scoped to a user and invalidated on edits',async()=>{
  const a=await client(diner), b=await client(diner)
  await a('add_to_cart',dish)
  assert.equal((await b('view_cart')).total,0)
  assert.ok((await a('place_order')).error)
  const {confirmation_id}=await a('preview_order')
  assert.ok((await b('place_order',{confirmation_id})).error)
  await a('add_to_cart',dish)
  assert.ok((await a('place_order',{confirmation_id})).error)
  const fresh=await a('preview_order')
  const results=await Promise.all([1,2].map(()=>a('place_order',{confirmation_id:fresh.confirmation_id})))
  assert.equal(results.filter(o=>o.status==='PLACED').length,1)
  const {order_id}=await a('track_order')
  assert.ok((await b('cancel_order',{order_id})).error)
  assert.equal((await a('cancel_order',{order_id})).status,'CANCELLED')
})
test('expiry and deterministic clock',()=>{
  const u={profile:profile(diner),lines:{D0001:1}}
  const {confirmation_id}=execute(u,'preview_order',{})
  u.preview.expires=0
  assert.throws(()=>execute(u,'place_order',{confirmation_id}),/expired/)
  assert.deepEqual([0,15,30,45,60].map(s=>status({created:0},s*1000)),['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'])
})
test('suggestions need a choice before a preview',async()=>{
  const api=await client(diner)
  assert.equal((await api('chat',{text:'Suggest dinner'})).kind,'suggest')
  assert.equal((await api('view_cart')).total,0)
  assert.equal((await api('chat',{text:'first'})).kind,'preview')
})
test('large carts require two different approvals',async()=>{
  const api=await client(diner)
  await api('add_to_cart',{...dish,quantity:7})
  const turn=text=>api('chat',{text})
  assert.equal((await turn('preview')).kind,'preview')
  assert.equal((await turn('yes')).kind,'again')
  assert.ok((await api('track_order')).error)
  assert.equal((await turn('yes')).kind,'placed')
})
test('chat preserves quantity and reduces spice on swap',async()=>{
  const api=await client(diner)
  const turn=text=>api('chat',{text})
  assert.equal((await turn('order something spicy')).kind,'preview')
  assert.equal((await turn('make it two')).kind,'preview')
  assert.equal((await turn('swap it for something less spicy')).kind,'preview')
  const [line]=(await api('view_cart')).items
  assert.equal(line.quantity,2)
  assert.ok(line.spice_level<5)
  assert.equal((await turn('no')).kind,'paused')
  assert.equal((await turn('yes')).kind,'clarify')
})

test('saved restaurants and order history are private, reorders need a new preview',async()=>{
  const a=await client(diner),b=await client(diner)
  const {restaurants}=await post('/api/explore')
  assert.ok(restaurants.length && restaurants.every(r=>r.is_open && !r.description))
  await a('favourite',{id:'R001',saved:true})
  assert.deepEqual((await a('library')).saved,['R001'])
  assert.deepEqual(await b('library'),{saved:[],orders:[]})
  await a('add_to_cart',dish)
  const {confirmation_id}=await a('preview_order')
  const {order_id}=await a('place_order',{confirmation_id})
  assert.equal((await a('library')).orders[0].order_id,order_id)
  assert.ok((await b('reorder',{order_id})).error)
  assert.equal((await a('reorder',{order_id})).total,343)
  assert.ok((await a('reorder',{order_id})).error)
  assert.ok((await a('place_order',{confirmation_id})).error)
  await a('profile',{...diner,budget:100})
  assert.ok((await a('reorder',{order_id})).error)
  assert.equal((await a('view_cart')).total,0)
})

test('switching kitchens is conditional on the cart seen by the diner',async()=>{
  const api=await client(diner)
  await api('add_to_cart',dish)
  const previous={D0001:1}
  assert.ok((await api('switch-restaurant',{previous,dish_id:'D0002'})).error)
  assert.equal((await api('view_cart')).total,343)
  const {restaurants}=await api('search_restaurants')
  const other=restaurants.find(r=>r.id!=='R001').items[0].id
  await api('add_to_cart',dish)
  assert.ok((await api('switch-restaurant',{previous,dish_id:other})).error)
  const result=await api('switch-restaurant',{previous:{D0001:2},dish_id:other})
  assert.deepEqual(result.items.map(i=>i.id),[other])
})
