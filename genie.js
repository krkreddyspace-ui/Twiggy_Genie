import {shops,menu} from './catalog.js'

const names=[...new Set([...menu.values()].map(d=>d.name.toLowerCase().split(' (')[0]))].sort((a,b)=>b.length-a.length)
const cuisines=[...new Set(shops.map(r=>r.cuisine.toLowerCase()))]
const terms=['chicken biryani','fried rice','paneer','chicken','dosa','noodles','prawn','salad','rice','egg','idli','sambar','mutton','fish','vada','chaat']
const amount=t=>Number(t.match(/\b(?:under|below|within|budget|max|less than|upto|up to|₹)\s*(?:rs\.?|₹)?\s*(\d+)(?!\d|\s*min)/)?.[1])||undefined

function parse(t) {
  const cuisine=cuisines.find(c=>t.includes(c)) || (/\bdessert|sweet|meetha/.test(t)?'desserts':undefined)
  const positive=t.replace(/\b(?:no|without|avoid|allergic to) (?:egg|prawn|chicken|fish)s?\b/g,'')
  const query=[...names,...terms].find(n=>positive.includes(n))
  const shop=shops.find(r=>t.includes(r.name.toLowerCase()) && new RegExp(r.name.split(' ').at(-1)+'\\b').test(t))
  const exclude_allergens=[]
  for(const [key,re] of Object.entries({
    peanut:/peanuts?|groundnuts?/,tree_nut:/tree nuts?|cashews?|almonds?/,dairy:/dairy|milk/,
    shellfish:/shellfish/,soy:/soy/,egg:/eggs?/,gluten:/gluten/
  })) {
    if(new RegExp('(no |without |allergic to |avoid |free of )('+re.source+')\\b|('+re.source+')[ -]free').test(t)) exclude_allergens.push(key)
  }
  if(/\b(no|without|avoid) nuts/.test(t)) exclude_allergens.push('peanut','tree_nut')
  const diet=/jain/.test(t)?'jain':/eggetarian/.test(t)?'eggetarian':/\bveg(etarian)?\b/.test(t.replace(/non[ -]veg/g,''))?'veg':undefined
  const mild=/mild|less spicy|not spicy|kam teekha/.test(t)
  return {query,cuisine,restaurant_id:shop?.id,diet,exclude_allergens,max_price:amount(t),
    max_eta:Number(t.match(/(\d+)\s*min/)?.[1])||undefined,
    min_spice:!mild && /spicy|teekha|tikha/.test(t)?4:undefined,max_spice:mild?2:undefined}
}

// Optional model only translates unfamiliar phrasing. It has no tools or checkout authority.
export async function interpret(text) {
  const local=process.env.OLLAMA_URL
  if(!local && !process.env.OPENAI_API_KEY) return {}
  const endpoint=local ? new URL('/v1/chat/completions',local) : 'https://api.openai.com/v1/chat/completions'
  const headers={'Content-Type':'application/json'}
  if(!local) headers.Authorization='Bearer '+process.env.OPENAI_API_KEY
  const response=await fetch(endpoint,{
    method:'POST',signal:AbortSignal.timeout(local?90000:8000),headers,
    body:JSON.stringify({model:process.env.MODEL||(local?'llama3.2':'gpt-4o-mini'),temperature:0,max_tokens:120,response_format:{type:'json_object'},messages:[
      {role:'system',content:'Correct spelling errors and translate the requested dish into an English menu search keyword. Return only JSON {"query":"keyword"} using one of these keywords: '+terms.concat(['biryani','puri','khichdi','tikka','dal','kulfi','manchurian','upma','gulab jamun','rasmalai','pav bhaji']).join(', ')+'. If ambiguous, unrelated or not represented return {}. Never include extra fields.'},
      {role:'user',content:text}
    ]})
  })
  if(!response.ok) return {}
  const result=JSON.parse((await response.json()).choices[0].message.content)
  const query=typeof result.query==='string' ? result.query.trim().toLowerCase() : ''
  if(process.env.TEST_LOCAL_MODEL) console.log('Model keyword:',query)
  return query && (names.some(name=>name.includes(query)) || terms.includes(query)) ? {query} : {}
}

export async function reply(text,state,profile,call) {
  const t=text.toLowerCase().trim().replace(/[.!?]+$/,'')
  const say=(kind,message)=>({kind,message})
  const ask=message=>say('clarify',message)
  const refuse=message=>say('refuse',message)
  const pending=state.id
  state.id=null
  if(/^(yes|yes please|confirm|haan|ha|place it|place order)$/.test(t)) {
    if(!pending) return ask('Which cart should I preview first?')
    const order=await call('place_order',{confirmation_id:pending})
    if(order.status==='CONFIRM_AGAIN'){
      state.id=order.confirmation_id
      return say('again','That’s above ₹2,000. Reply yes again to spend ₹'+order.total+'.')
    }
    state.filters={}
    return say('placed','Order placed at '+order.restaurant+'. I’ll keep you posted.')
  }
  if(/^(no|nope|stop|nahi)$/.test(t)){
    state.options=null
    return say('paused','Nothing ordered. Your cart is saved.')
  }
  if(/^(cancel|cancel (my |the )?order)$/.test(t)){
    if(pending) return say('paused','Checkout stopped. Your cart is saved.')
    await call('cancel_order')
    return say('cancelled','Order cancelled.')
  }
  if(/track|status|where is my order/.test(t)){
    const o=await call('track_order')
    return say('tracking',o.restaurant+' · '+o.status.replaceAll('_',' '))
  }
  const cart=await call('view_cart')
  async function preview(){
    const p=await call('preview_order')
    state.id=p.confirmation_id
    return say('preview',p.items.map(i=>i.quantity+' × '+i.name).join(', ')+' from '+p.restaurant+
      '\n₹'+p.total+' · '+p.eta_minutes+' min · '+p.address+
      (p.requires_double_confirmation?'\nAbove ₹2,000. I’ll check twice.':'')+'\nPlace this order? Reply yes or no.')
  }
  if(/^(cart|preview|checkout|show (my )?cart)$/.test(t)) return cart.total?preview():ask('What would you like to add?')
  if(/^(clear|empty)( my| the)?( cart)?$/.test(t)){
    for(const i of cart.items) await call('add_to_cart',{dish_id:i.id,quantity:0})
    state.filters={}
    return say('cleared','Cart cleared.')
  }
  const edit=/make it|change (it|quantity)|swap|replace|less spicy|instead/.test(t)
  const line=cart.items.length===1?cart.items[0]:cart.items.find(i=>t.includes(i.name.toLowerCase().split(' ')[0]))
  if(edit && !line) return ask('Which dish should I change?')
  let qty=Number(t.match(/(?:^|order |add |make it |for )(\d+)\b(?!\s*(minutes?|mins?|rupees))/)?.[1]||
    (/\b(two|do plate)\b/.test(t)?2:/\bthree\b/.test(t)?3:/\bone\b/.test(t)?1:edit?line.quantity:1))
  const usual=/usual|reorder|same as last/.test(t)
  let selected
  if(usual){
    const last=await call('track_order')
    if(last.status==='CANCELLED'||last.items.length!==1) return ask('Which dish would you like to repeat?')
    selected=last.items[0].id
    qty=last.items[0].quantity
  }
  const choice=t.match(/^(?:add |order |get )?(?:the )?(first|second|third|1|2|3)(?: one| option)?$/)
  if(choice){
    const index=({first:1,second:2,third:3})[choice[1]] || Number(choice[1])
    const pick=state.options?.[index-1]
    if(!pick) return ask('Which dish would you like me to find?')
    state.options=null
    await call('add_to_cart',{dish_id:pick.id,quantity:pick.qty})
    state.filters=pick.filters
    return preview()
  }
  state.options=null
  const phrase=t.split(/\b(?:for something|with|for a)\b/)[0]
  let f=parse(t)
  if(edit){
    const swap=t.match(/(?:swap|replace).*?(?: for | with )(.+)/)
    f={...state.filters,...Object.fromEntries(Object.entries(parse(swap?.[1]||t)).filter(([,v])=>v!==undefined))}
    f.exclude_allergens=[...new Set([...(state.filters?.exclude_allergens||[]),...f.exclude_allergens])]
    if(/less spicy/.test(t)){
      if(line.spice_level===1) return ask('This is already at the mildest level. Try a different dish?')
      delete f.query
      delete f.cuisine
      delete f.min_spice
      f.max_spice=line.spice_level-1
    }else if(!swap) selected=line.id
  }
  if(/from .+\d/.test(phrase)&&!f.restaurant_id) return ask('I can’t find that restaurant. Which other place should I try?')
  if(/^(something nice|anything|something|food|i am hungry)$/.test(t)) return ask('What dish or cuisine are you in the mood for?')
  if(!selected && !f.query && !f.cuisine && !f.restaurant_id && !f.min_spice && !f.max_spice &&
     !f.diet && !f.max_price && !/breakfast|lunch|dinner/.test(t)){
    const extra=await interpret(text).catch(()=>({}))
    if(!extra.query && !extra.cuisine) return ask('What dish or cuisine are you in the mood for?')
    f={...extra,...Object.fromEntries(Object.entries(f).filter(([,v])=>v!==undefined))}
  }
  if(/allergic|allergy/.test(t)&&!f.exclude_allergens.length) return ask('Which allergen should I exclude?')
  if((profile.allergens.includes('shellfish')||f.exclude_allergens.includes('shellfish')) && /prawn|shrimp|crab/.test(f.query||'')) return refuse('That contains shellfish. Would you like a vegetarian option?')
  if((profile.allergens.includes('egg')||f.exclude_allergens.includes('egg')) && /egg/.test(f.query||'')) return refuse('That dish contains egg. Would you like a vegetarian option?')
  const cap=Math.min(profile.budget,f.max_price??Infinity)
  const remaining=cap-cart.total+(edit?line.price*line.quantity:0)
  const filters={...f,max_price:Math.floor(remaining/qty)}
  if(cart.total && (!edit||cart.items.length>1)) filters.restaurant_id=cart.items[0].restaurant_id
  const {restaurants}=await call('search_restaurants',filters)
  const options=restaurants.flatMap(r=>r.items).filter(i=>!selected||i.id===selected)
  const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit'}).format())
  const preferred=/light/.test(t)?/salad|sprouts|idli/i:hour<11?/dosa|idli|upma/i:/rice|biryani|thali/i
  const score=i=>i.rating-i.eta_minutes/100+(preferred.test(i.name)?0.4:0)
  const best=options.sort((a,b)=>score(b)-score(a))[0]
  if(!best && !edit && !usual && !f.restaurant_id && /paneer biryani|chicken biryani/.test(f.query||'')){
    const fallback={...filters,query:f.query.includes('paneer')?'paneer':'chicken'}
    delete fallback.cuisine
    const alternatives=await call('search_restaurants',fallback)
    const other=alternatives.restaurants.flatMap(r=>r.items).sort((a,b)=>score(b)-score(a))[0]
    if(other){
      state.options=[{id:other.id,qty,filters:{...f,query:other.name,cuisine:undefined}}]
      return say('alternative','I couldn’t find that biryani in '+profile.city+'. Would you like '+qty+' × '+other.name+' for ₹'+other.price*qty+' instead? Say “first” to preview it.')
    }
  }
  if(!best && !edit && !usual && f.cuisine==='desserts' && !f.restaurant_id){
    const fallback={...filters}
    delete fallback.cuisine
    delete fallback.query
    const alternatives=await call('search_restaurants',fallback)
    const snack=alternatives.restaurants.flatMap(r=>r.items).sort((a,b)=>a.price-b.price)[0]
    if(!snack) return refuse('I couldn’t find a dessert or another eligible item within ₹'+cap+' in '+profile.city+'. Would you like to try a different budget?')
    state.options=[{id:snack.id,qty,filters:{...f,cuisine:undefined,query:snack.name}}]
    return say('alternative','No dessert fits in '+profile.city+'. If you’re open to a savoury option, '+snack.name+' costs ₹'+snack.price*qty+'. Say “first” to preview it.')
  }
  if(!best) return refuse('No match in '+profile.city+' within your budget and food restrictions. Try another dish or quantity?')
  if(/suggest|show|recommend|options/.test(t)&&!/\border\b/.test(t))
  {
    state.options=options.slice(0,3).map(i=>({id:i.id,qty,filters:f}))
    return say('suggest',options.slice(0,3).map((i,n)=>(n+1)+'. '+i.name+' · ₹'+i.price+' · '+i.eta_minutes+' min').join('\n')+'\nWhich would you like? Say first, second or third.')
  }
  await call('add_to_cart',{dish_id:best.id,quantity:qty,replace_id:edit?line.id:undefined})
  state.filters=f
  return preview()
}
