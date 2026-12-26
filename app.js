const $=id=>document.getElementById(id)
const paths={
 spark:'M10 3Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 3Z M19 2V8M16 5H22',
 pin:'M20 10Q20 15 12 22Q4 15 4 10A8 8 0 1 1 20 10ZM15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10',
 down:'M5 9L12 16L19 9',heart:'M12 21L4 13C-3 5 7 -1 12 6C17 -1 27 5 20 13Z',
 clock:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 6V12L16 14',
 user:'M16 8A4 4 0 1 1 8 8A4 4 0 1 1 16 8M4 21C4 13 20 13 20 21',
 exit:'M10 3H3V21H10M9 12H22M17 7L22 12L17 17',arrow:'M4 12H20M13 5L20 12L13 19',
 mic:'M9 5A3 3 0 0 1 15 5V12A3 3 0 0 1 9 12ZM5 11A7 7 0 0 0 19 11M12 18V22',
 volume:'M3 9H7L13 4V20L7 15H3ZM17 9Q20 12 17 15M20 6Q25 12 20 18',
 bag:'M4 7H20L21 21H3ZM8 9V6A4 4 0 0 1 16 6V9M9 14Q12 18 15 14',
 shield:'M12 2L21 6Q21 18 12 22Q3 18 3 6ZM8 12L11 15L16 9',
 search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L22 22',x:'M5 5L19 19M19 5L5 19',
 fire:'M12 22C2 22 2 12 8 8L9 12Q14 7 11 2Q20 7 20 15Q20 22 12 22Z',
 leaf:'M5 18Q0 6 21 3Q20 24 5 18ZM3 22L15 10',
 cake:'M3 21V10L17 5L21 10V21ZM4 11H20M4 16H20M12 5V2'
}
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))
const token=sessionStorage.twiggy
let profile={city:'Bengaluru',diet:'veg',budget:500,allergens:[]}
let cart={items:[],total:0}, busy=false, restaurants=[],saved=[],orders=[],savedOnly=false,limit=9
const diets={veg:'Vegetarian',jain:'Jain',eggetarian:'Eggetarian',nonveg:'All diets'}
const cuisines=['South Indian','Chinese','Biryani','Street Food','Healthy','Desserts','North Indian','Seafood']
const sheet=$('sheet'), panel=$('body'), account=$('account'), mode=$('mode')
const narrow=()=>matchMedia('(max-width:930px)').matches
function el(tag,text,cls){
  const n=document.createElement(tag)
  if(cls)n.className=cls
  if(text!=null)n.textContent=text
  return n
}
function button(text,action,cls){
  const b=el('button',text,cls)
  b.onclick=()=>Promise.resolve(action()).catch(e=>notify(e.message))
  return b
}
function row(...nodes){
  const r=el('div',null,'row')
  r.append(...nodes)
  return r
}
let toastTimer
function notify(text){
  const t=$('toast')
  ;(sheet.open?sheet:document.body).append(t)
  t.textContent=text
  t.hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>t.hidden=true,3600)
}
function show(title){
  $('sheetTitle').textContent=title
  panel.replaceChildren()
  sheet.showModal()
  sheet.scrollTop=0
}
$('dismiss').onclick=()=>sheet.close()
function drawer(open){
  if(narrow()){
    document.querySelector('header').inert=open
    document.querySelector('.left').inert=open
    $('dock').inert=open
  }else for(const node of document.querySelectorAll('header,.left,#dock'))node.inert=false
  const wasOpen=$('sidebar').classList.contains('open')
  $('sidebar').classList.toggle('open',open)
  if(wasOpen&&!open&&narrow())$('openCart').focus({preventScroll:true})
  $('shade').hidden=!open||!narrow()
  if(open){
    $('sidebar').scrollTop=0
    if(narrow()) $('closeCart').focus()
  }
}
$('openCart').onclick=()=>drawer(true)
$('shade').onclick=$('closeCart').onclick=()=>drawer(false)
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!sheet.open)drawer(false)})
matchMedia('(max-width:930px)').onchange=()=>drawer(false)
function signIn(intent){
  if(sheet.open) sheet.close()
  drawer(false)
  if(intent) sessionStorage.intent=JSON.stringify(intent)
  else sessionStorage.removeItem('intent')
  $('error').textContent=''
  $('dialog').showModal()
}
for(const id of ['profile','city','edit']) $(id).onclick=()=>signIn()
$('close').onclick=()=>$('dialog').close()
for(const a of ['peanut','tree_nut','egg','soy','dairy','gluten','shellfish']){
  const box=el('input'), label=el('label')
  box.type='checkbox'
  box.value=a
  label.append(box,' '+a.replace('_',' '))
  $('allergens').append(label)
}
mode.onchange=()=>{
  $('credentials').hidden=['eval/token','profile'].includes(mode.value)
  $('details').hidden=mode.value==='login'
  for(const field of account.querySelectorAll('fieldset')) field.disabled=field.hidden
}
mode.onchange()
function reset(){
  sessionStorage.removeItem('twiggy')
  sessionStorage.removeItem('intent')
  location.reload()
}
async function request(path,data={}){
  const r=await fetch('/api/'+path,{method:'POST',headers:{Authorization:'Bearer '+(token||''),'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(r.status===401){reset();throw Error('Your session expired.')}
  if(!r.ok)throw Error((await r.json()).error||'Please try again.')
  return r
}
const api=async(path,data)=>(await request(path,data)).json()
$('logout').onclick=()=>api('logout').finally(reset)
account.onsubmit=async e=>{
  e.preventDefault()
  const submit=account.querySelector('.primary')
  const data=Object.fromEntries(new FormData(account))
  if(mode.value!=='login'){
    data.budget=Number(data.budget)
    data.allergens=[...$('allergens').querySelectorAll(':checked')].map(b=>b.value)
  }
  submit.disabled=true
  try{
    const r=await api(mode.value,data)
    if(r.token)sessionStorage.twiggy=r.token
    location.reload()
  }catch(err){$('error').textContent=err.message;submit.disabled=false}
}

function toggle(b,on){b.setAttribute('aria-pressed',String(on))}
const active=id=>$(id).getAttribute('aria-pressed')==='true'
function resetFilters(){
  for(const id of ['fast','cheap','mild'])toggle($(id),false)
  $('cuisine').value=$('query').value=''
  $('sort').value='rating'
  limit=9
  renderGrid()
}
function matches(r,d){
  const q=$('query').value.trim().toLowerCase()
  return (!active('fast')||d.eta_minutes<=30)&&(!active('cheap')||d.price<250)&&(!active('mild')||d.spice_level<=2)
    && [r.name,d.name,r.cuisine].some(s=>s.toLowerCase().includes(q))
}
function renderGrid(){
  $('heading').textContent=savedOnly?'Saved places':'Explore nearby'
  toggle($('saved'),savedOnly)
  const grid=$('grid')
  grid.replaceChildren()
  const list=[]
  for(const r of restaurants){
    if(savedOnly&&!saved.includes(r.id)||$('cuisine').value&&$('cuisine').value!==r.cuisine)continue
    const dishes=r.items.filter(d=>matches(r,d))
    if(!dishes.length)continue
    list.push({r,dishes,time:Math.min(...dishes.map(d=>d.eta_minutes)),price:Math.min(...dishes.map(d=>d.price))})
  }
  const by=$('sort').value
  list.sort((a,b)=>by==='rating'?b.r.rating-a.r.rating:a[by]-b[by])
  $('results').textContent=list.length+' open in '+profile.city+' · '+diets[profile.diet]+' · Up to ₹'+profile.budget
  $('more').hidden=list.length<=limit
  if(!list.length){
    const empty=el('div',null,'empty panel')
    empty.append(el('b',savedOnly?'No saved places match':'No matches here'),el('p','Try another filter or change your delivery preferences.'),button('Show all restaurants',()=>{savedOnly=false;resetFilters()},'dark'))
    grid.append(empty)
  }
  for(const {r,dishes,time,price} of list.slice(0,limit)){
    const card=el('article',null,'card')
    const copy=el('div',null,'copy')
    const title=el('h3')
    const open=button(r.name,()=>openMenu(r,dishes))
    title.append(open)
    const info=el('div',null,'meta')
    info.innerHTML=icon('clock')
    info.append(time+' min · From ₹'+price)
    copy.append(row(title,el('span','★ '+r.rating,'rating')),el('small',r.cuisine+' · '+dishes.length+' dishes'),info)
    const heart=button('',async()=>{
      if(!token)return signIn({save:r.id})
      heart.disabled=true
      try{await savePlace(r.id,!saved.includes(r.id))}finally{heart.disabled=false}
    },'heart')
    heart.innerHTML=icon('heart')
    heart.setAttribute('aria-label',(saved.includes(r.id)?'Unsave ':'Save ')+r.name)
    toggle(heart,saved.includes(r.id))
    card.append(el('div',null,'photo tile'+cuisines.indexOf(r.cuisine)),copy,heart)
    grid.append(card)
  }
}
async function savePlace(id,value){
  saved=(await api('favourite',{id,saved:value})).saved
  renderGrid()
  notify(value?'Restaurant saved':'Removed from saved places')
}
$('saved').onclick=()=>{
  if(!token)return signIn({saved:true})
  savedOnly=!savedOnly
  resetFilters()
  $('discover').scrollIntoView()
}
for(const id of ['fast','cheap','mild'])$(id).onclick=()=>{toggle($(id),!active(id));limit=9;renderGrid()}
for(const id of ['query','sort','cuisine'])$(id).oninput=()=>{limit=9;renderGrid()}
$('more').onclick=()=>{limit+=9;renderGrid()}

function stepper(id,name,quantity){
  const box=el('div',null,'step')
  const change=(label,delta)=>{
    const b=button(label,()=>editCart(id,quantity+delta))
    b.setAttribute('aria-label',(delta>0?'Increase ':'Decrease ')+name)
    return b
  }
  box.append(change('−',-1),el('b',quantity),change('+',1))
  return box
}
let updateMenu
sheet.onclose=()=>{updateMenu=null}
function openMenu(r,initial=r.items){
  show(r.name)
  const input=el('input'), search=el('label',null,'search'), list=el('div')
  input.type='search'
  input.placeholder='Search this menu'
  input.setAttribute('aria-label','Search this menu')
  search.append(input)
  let dishes=initial
  const all=button('See all '+r.items.length+' dishes',()=>{dishes=r.items;all.hidden=true;input.value='';updateMenu()},'link')
  all.hidden=dishes.length===r.items.length
  const view=button('View cart',()=>{sheet.close();drawer(true)},'dark')
  panel.append(row(el('small',r.cuisine+' · ★ '+r.rating+' · '+diets[profile.diet]),view),search,all,list)
  updateMenu=()=>{
    view.textContent='Cart · ₹'+cart.total
    view.disabled=!cart.total
    list.replaceChildren()
    for(const d of dishes.filter(i=>i.name.toLowerCase().includes(input.value.trim().toLowerCase()))){
      const line=el('div',null,'line'),info=el('div')
      const qty=cart.items.find(i=>i.id===d.id)?.quantity
      info.append(el('b',d.name),el('small','₹'+d.price+' · '+d.eta_minutes+' min · ★ '+d.rating),
        el('small',d.veg_type+' · Spice '+d.spice_level+'/5'+(d.jain_friendly?' · Jain':'')+(d.allergens.length?' · Contains '+d.allergens.join(', '):'')))
      const add=button('Add +',()=>editCart(d.id,1),'add')
      add.setAttribute('aria-label','Add '+d.name)
      line.append(info,qty?stepper(d.id,d.name,qty):add)
      list.append(line)
    }
    if(!list.children.length)list.textContent='No dishes match your search.'
  }
  input.oninput=updateMenu
  updateMenu()
}

async function editCart(id,quantity){
  if(!token)return signIn({add:id})
  if(busy)return notify('Finish the current request first.')
  busy=true
  try{
    const current=cart.items[0]?.restaurant_id
    const target=restaurants.find(r=>r.items.some(d=>d.id===id))
    if(quantity && current && target && target.id!==current){
      const previous=Object.fromEntries(cart.items.map(i=>[i.id,i.quantity]))
      if(!confirm('Start a new cart at '+target.name+'? This will replace your ₹'+cart.total+' cart from '+cart.restaurant+'.'))return
      renderCart(await api('switch-restaurant',{dish_id:id,previous}))
    }else renderCart(await api('add_to_cart',{dish_id:id,quantity,set:true}))
    removeActions()
    notify(quantity?'Cart updated':'Removed from cart')
  }finally{busy=false}
}
function renderCart(c){
  cart=c
  const items=$('items')
  items.replaceChildren()
  if(!c.total){
    const empty=el('div',null,'empty'), bag=el('i')
    bag.innerHTML=icon('bag')
    empty.append(bag,el('b','Your cart is empty'),el('p','Pick a dish below or ask Genie to find something for you.'))
    items.append(empty)
  }else{
    const shop=restaurants.find(r=>r.id===c.items[0].restaurant_id)
    items.append(el('h3',c.restaurant),el('small',c.eta_minutes+' min · '+c.address))
    for(const i of c.items){
      const info=el('div')
      info.append(el('b',i.name),el('small','₹'+i.price*i.quantity))
      const line=row(info,stepper(i.id,i.name,i.quantity))
      line.className='line'
      items.append(line)
    }
    if(shop)items.append(button('+ Add from this menu',()=>{drawer(false);openMenu(shop)},'link'))
  }
  $('total').textContent='₹'+c.total
  $('openCart').querySelector('span').textContent='View cart · ₹'+c.total
  $('budget').max=profile.budget
  $('budget').value=c.total
  $('balance').textContent='₹'+(profile.budget-c.total)+' left of ₹'+profile.budget+' budget'
  $('badge').textContent=c.items.reduce((n,i)=>n+i.quantity,0)
  $('checkout').disabled=!c.total
  $('clear').hidden=!c.total
  if(sheet.open)updateMenu?.()
}
const stages=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED']
function orderCard(o){
  const card=el('article',null,'order')
  const label=o.status.toLowerCase().replaceAll('_',' ')
  const bar=el('progress')
  bar.max=5
  bar.value=stages.indexOf(o.status)+1
  card.append(row(el('b',o.restaurant),el('b','₹'+o.total)),
    el('small','Order '+o.order_id.slice(0,6)+' · '+label),
    el('p',o.items.map(i=>i.quantity+' × '+i.name).join(', ')))
  if(o.status!=='CANCELLED')card.append(bar)
  if(bar.value===1||bar.value===2){
    card.append(button('Cancel order',async()=>{
      if(!confirm('Cancel the order from '+o.restaurant+'?'))return
      await api('cancel_order',{order_id:o.order_id})
      await library()
    },'link'))
  }else if(!bar.value||bar.value===5){
    card.append(button('Add again',async()=>{
      if(busy)return
      busy=true
      try{
        renderCart(await api('reorder',{order_id:o.order_id}))
        removeActions()
        sheet.close()
        drawer(true)
      }finally{busy=false}
    },'link'))
  }
  return card
}
function historyPanel(){
  panel.replaceChildren(...orders.map(orderCard))
  if(!orders.length)panel.append(el('p','Your orders will appear here after you confirm checkout.','empty'))
}
async function library(){
  const data=await api('library')
  orders=data.orders
  saved=data.saved
  const latest=orders[0]
  $('tracking').hidden=!latest||['DELIVERED','CANCELLED'].includes(latest.status)
  if(latest)$('tracking').replaceChildren(orderCard(latest))
  if(sheet.open && $('sheetTitle').textContent==='Your orders')historyPanel()
}
$('orders').onclick=async()=>{
  if(!token)return signIn({orders:true})
  show('Your orders')
  historyPanel()
  await library().catch(e=>notify(e.message))
}
function message(kind,text){
  const n=el('div',text,kind)
  $('feed').append(n)
  $('feed').scrollTop=$('feed').scrollHeight
  return n
}
async function events(){
  const response=await fetch('/api/events',{headers:{Authorization:'Bearer '+token}})
  if(response.status===401)return reset()
  if(!response.ok)throw Error('Updates unavailable')
  let buffer=''
  for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
    buffer+=chunk
    const parts=buffer.split('\n\n')
    buffer=parts.pop()
    for(const part of parts){
      if(!part.startsWith('data: '))continue
      const o=JSON.parse(part.slice(6))
      const status='Order '+o.id.slice(0,6)+' · '+o.status.toLowerCase().replaceAll('_',' ')
      message('trace',status)
      $('resume').hidden=false
      if($('conversation').hidden)notify(status)
      await library()
    }
  }
}
async function follow(){
  try{await events()}catch{notify('Reconnecting to order updates…')}
  setTimeout(follow,5000)
}
function chat(open=true){
  drawer(false)
  $('conversation').hidden=!open
  $('welcome').hidden=open
  $('resume').hidden=open||!$('feed').children.length
  $('genie').scrollIntoView({block:'start'})
  $('feed').scrollTop=$('feed').scrollHeight
}
function removeActions(){$('feed').querySelectorAll('.choices').forEach(el=>el.remove())}
function actions(kind){
  const group=el('div',null,'choices')
  const option=(label,text,cls)=>group.append(button(label,()=>send(text),cls))
  if(kind==='preview'||kind==='again'){
    option(kind==='again'?'Yes, confirm again':'Yes, place order','yes','primary')
    option('No, keep cart','no')
  }else if(kind==='suggest'||kind==='alternative'){
    const count=kind==='alternative'?1:$('feed').querySelector('.genie:last-child').textContent.split('\n').length-1
    ;['first','second','third'].slice(0,count).forEach((choice,index)=>option('Preview '+(index+1),choice))
  }else if(kind==='placed'){
    group.append(button('Track order',()=>$('orders').click()))
  }else if(kind==='clarify'||kind==='refuse'){
    group.append(button('Browse menus',()=>{chat(false);$('discover').scrollIntoView()}))
  }
  if(group.children.length){
    $('feed').append(group)
    $('feed').scrollTop=$('feed').scrollHeight
  }
}
async function send(text){
  if(busy||!text.trim())return
  if(!token)return signIn({chat:text})
  busy=true
  chat()
  removeActions()
  $('send').disabled=true
  $('prompt').value=''
  message('mine',text)
  const trace=message('trace','Checking…'),answer=message('genie',''),calls=[]
  try{
    const r=await request('chat',{text})
    let buffer=''
    for await(const chunk of r.body.pipeThrough(new TextDecoderStream())){
      buffer+=chunk
      const parts=buffer.split('\n')
      buffer=parts.pop()
      for(const line of parts){
        const event=JSON.parse(line)
        if(event.cart)renderCart(event.cart)
        if(event.tool)calls.push(event.tool.replaceAll('_',' '))
        trace.hidden=!calls.length
        trace.textContent=calls.join(' → ')
        if(event.delta)answer.textContent+=event.delta
        if(event.kind)actions(event.kind)
        $('feed').scrollTop=$('feed').scrollHeight
      }
    }
    if(active('audio')&&window.speechSynthesis)speechSynthesis.speak(new SpeechSynthesisUtterance(answer.textContent))
  }catch(e){answer.textContent=e.message}
  finally{busy=false;$('send').disabled=false}
}
$('compose').onsubmit=e=>{e.preventDefault();send($('prompt').value)}
$('ideas').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.id==='resume')chat()
  else send(b.textContent.trim())
}
$('minimize').onclick=()=>chat(false)
$('ask').onclick=()=>{if($('feed').children.length)chat();else $('genie').scrollIntoView();$('prompt').focus({preventScroll:true})}
$('clear').onclick=()=>send('clear cart')
$('checkout').onclick=()=>send('preview')
$('audio').hidden=!window.speechSynthesis
$('audio').onclick=()=>{toggle($('audio'),!active('audio'));speechSynthesis.cancel();notify(active('audio')?'Spoken replies on':'Spoken replies off')}
const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
$('mic').hidden=!Speech
$('mic').onclick=()=>{
  if(active('mic'))return
  const recognition=new Speech()
  recognition.lang='en-IN'
  recognition.onresult=e=>{$('prompt').value=e.results[0][0].transcript}
  recognition.onerror=()=>notify('Voice input unavailable. Try typing your request.')
  recognition.onend=()=>toggle($('mic'),false)
  recognition.start()
  toggle($('mic'),true)
  notify('Listening…')
}

async function start(){
  renderCart(cart)
  if(token){
    const [p,c,data]=await Promise.all([api('profile'),api('view_cart'),api('search_restaurants'),library()])
    profile=p
    cart=c
    restaurants=data.restaurants
    $('city').querySelector('span').textContent=p.city
    $('profile').querySelector('span').textContent='Profile'
    $('logout').hidden=false
    $('guestNote').hidden=true
    for(const key of ['city','address','diet','budget'])account.elements[key].value=p[key]
    for(const box of $('allergens').querySelectorAll('input'))box.checked=p.allergens.includes(box.value)
    mode.value='profile'
    mode.hidden=true
    mode.onchange()
    follow()
    setInterval(async()=>{
      if(busy||document.hidden)return
      try{
        const next=await api('view_cart')
        if(!busy&&JSON.stringify(cart)!==JSON.stringify(next)){
          removeActions()
          renderCart(next)
        }
      }catch{}
    },7500)
  }else restaurants=(await api('explore')).restaurants
  for(const c of new Set(restaurants.map(r=>r.cuisine)))$('cuisine').add(new Option(c,c))
  $('preferences').replaceChildren(...[diets[profile.diet],'₹'+profile.budget+' budget',...profile.allergens.map(a=>'No '+a.replace('_',' '))].map(t=>el('span',t)))
  renderCart(cart)
  renderGrid()
  if(!token)return
  const intent=JSON.parse(sessionStorage.intent||'{}')
  sessionStorage.removeItem('intent')
  if(intent.add){
    const r=restaurants.find(r=>r.items.some(i=>i.id===intent.add))
    if(!r)return notify('That dish isn’t available with this profile.')
    openMenu(r)
    await editCart(intent.add,1)
  }
  if(intent.save)await savePlace(intent.save,true)
  if(intent.saved)$('saved').click()
  if(intent.orders)$('orders').click()
  if(intent.chat)await send(intent.chat)
}
start().catch(e=>{notify(e.message);$('results').replaceChildren(button('Reload menu',()=>location.reload(),'link'))})
