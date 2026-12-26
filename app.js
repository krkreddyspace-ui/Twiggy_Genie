const $=id=>document.getElementById(id)
let token=sessionStorage.twiggy||''
let working=false
const account=$('account')
const mode=$('mode')
function message(kind,text){
  const el=document.createElement('div')
  el.className=kind
  el.textContent=text
  $('feed').append(el)
  el.scrollIntoView({block:'nearest'})
  return el
}
async function request(path,data={}){
  const r=await fetch('/api/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(r.status===401){sessionStorage.removeItem('twiggy');location.reload()}
  if(!r.ok) throw Error((await r.json()).error)
  return r
}
const api=async(path,data)=>(await request(path,data)).json()
async function refresh(){
  const c=await api('view_cart')
  if(!working) renderCart(c)
}
function renderCart(c){
  $('items').textContent=c.total?c.restaurant+' · '+c.eta_minutes+' min':'Your picks will appear here.'
  for(const i of c.items){
    const row=document.createElement('p')
    row.textContent=i.quantity+' × '+i.name+' · ₹'+i.quantity*i.price
    $('items').append(row)
  }
  $('total').textContent='₹'+c.total
  $('checkout').disabled=!c.total
  $('clear').disabled=!c.total
}
async function events(){
  const response=await fetch('/api/events',{headers:{Authorization:'Bearer '+token}})
  if(!response.ok) return
  let buffer=''
  for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
    buffer+=chunk
    const parts=buffer.split('\n\n')
    buffer=parts.pop()
    for(const part of parts){
      if(part.startsWith('data: ')){
        const o=JSON.parse(part.slice(6))
        message('trace','Order '+o.id.slice(0,6)+' · '+o.status.toLowerCase().replaceAll('_',' '))
        refresh()
      }
    }
  }
}
async function start(){
  const p=await api('profile')
  $('profile').textContent=p.city+' ▾'
  $('logout').hidden=false
  $('preferences').textContent=[p.diet,'₹'+p.budget+' limit',...p.allergens.map(a=>'No '+a)].join(' · ')
  for(const [key,value] of Object.entries(p)) if(account.elements[key]) account.elements[key].value=value
  mode.value='profile'
  mode.hidden=true
  mode.onchange()
  await refresh()
  events().catch(()=>message('trace','Updates paused. Type “track” for the latest status.'))
}
mode.onchange=()=>{
  $('credentials').hidden=['eval/token','profile'].includes(mode.value)
  $('details').hidden=mode.value==='login'
  for(const field of account.querySelectorAll('fieldset')) field.disabled=field.hidden
}
mode.onchange()
$('profile').onclick=()=>$('dialog').showModal()
$('close').onclick=()=>$('dialog').close()
$('logout').onclick=async()=>{await api('logout');sessionStorage.removeItem('twiggy');location.reload()}
account.onsubmit=async e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(account))
  if(mode.value!=='login'){
    data.budget=Number(data.budget)
    data.allergens=data.allergens.split(',').map(s=>s.trim()).filter(Boolean)
  }
  try{
    const r=await api(mode.value,data)
    if(r.token) sessionStorage.twiggy=r.token
    location.reload()
  }catch(err){$('error').textContent=err.message}
}

async function send(text){
  if(working||!text.trim()) return
  if(!token){$('prompt').value=text;$('dialog').showModal();sessionStorage.draft=text;return}
  working=true
  $('send').disabled=true
  $('welcome').hidden=true
  $('prompt').value=''
  message('mine',text)
  const trace=message('trace','Checking…')
  const answer=message('genie','')
  const calls=[]
  try{
    const r=await request('chat',{text})
    let buffer=''
    for await(const chunk of r.body.pipeThrough(new TextDecoderStream())){
      buffer+=chunk
      const parts=buffer.split('\n')
      buffer=parts.pop()
      for(const line of parts){
        const event=JSON.parse(line)
        if(event.cart) renderCart(event.cart)
        if(event.tool) calls.push(event.tool.replaceAll('_',' '))
        trace.textContent=calls.join(' → ')
        if(event.delta) answer.textContent+=event.delta
        answer.scrollIntoView({block:'nearest'})
      }
    }
    if($('read').checked && window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(answer.textContent))
  }catch(e){answer.textContent=e.message}
  finally{working=false;$('send').disabled=false;$('prompt').focus()}
}
$('compose').onsubmit=e=>{e.preventDefault();send($('prompt').value)}
$('ideas').onclick=e=>{if(e.target.tagName==='BUTTON') send(e.target.textContent)}
$('clear').onclick=()=>send('clear cart')
$('checkout').onclick=()=>send('preview')
const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
$('mic').hidden=!Speech
$('mic').onclick=()=>{
  const recognition=new Speech()
  recognition.lang='en-IN'
  recognition.onresult=e=>{$('prompt').value=e.results[0][0].transcript}
  recognition.onend=()=>{$('mic').textContent='Mic'}
  recognition.start()
  $('mic').textContent='Listening…'
}
if(token){
  await start()
  $('prompt').value=sessionStorage.draft||''
  sessionStorage.removeItem('draft')
  setInterval(()=>{if(!working&&!document.hidden) refresh().catch(()=>{})},5000)
}else $('items').textContent='Choose a city and your food preferences to start.'
