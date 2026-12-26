import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,randomUUID,createHash,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {check,profile,search,shops} from './catalog.js'
import {execute,status} from './commerce.js'
import {tools,validate} from './tools.js'
import {reply} from './genie.js'

const derive=promisify(scrypt)
const hash=s=>createHash('sha256').update(s).digest('hex')
const db=new DatabaseSync(process.env.DB || 'twiggy.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,pass BLOB,session TEXT UNIQUE,expires INTEGER,data TEXT)')
const find=db.prepare('SELECT * FROM users WHERE session=? AND expires>?')
const save=db.prepare('UPDATE users SET data=? WHERE id=?')
const chats=new Map(), busy=new Set()
const assets={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/food.webp':'food.webp','/hero.webp':'hero.webp'}

async function auth(path,body) {
  const token=randomBytes(32).toString('hex')
  const expires=Date.now()+86400000
  const guest=path==='/api/eval/token'
  const email=guest?null:body.email?.toLowerCase().trim()
  if(!guest) check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)&&typeof body.password==='string'&&body.password.length>=8,'Enter an email and at least eight password characters.')
  if(path==='/api/login'){
    const row=db.prepare('SELECT * FROM users WHERE email=?').get(email)
    const key=await derive(body.password,row?.id||randomUUID(),64)
    check(row&&timingSafeEqual(key,row.pass),'Invalid email or password.')
    db.prepare('UPDATE users SET session=?,expires=? WHERE id=?').run(hash(token),expires,row.id)
  }else{
    const id=randomUUID()
    const data={profile:profile(body),orders:[],lines:{}}
    const key=guest?null:await derive(body.password,id,64)
    const result=db.prepare('INSERT OR IGNORE INTO users VALUES(?,?,?,?,?,?)').run(id,email,key,hash(token),expires,JSON.stringify(data))
    check(result.changes,'Email already registered.')
  }
  return {token}
}

function invoke(row,name,args) {
  const tool=tools.find(t=>t.name===name)
  check(tool,'Unknown tool')
  validate(tool.inputSchema,args)
  db.exec('BEGIN IMMEDIATE')
  try {
    const user=JSON.parse(db.prepare('SELECT data FROM users WHERE id=?').get(row.id).data)
    const result=execute(user,name,args)
    validate(tool.outputSchema,result)
    if(['add_to_cart','preview_order','place_order','cancel_order'].includes(name)) save.run(JSON.stringify(user),row.id)
    db.exec('COMMIT')
    return result
  }catch(e){
    db.exec('ROLLBACK')
    throw e
  }
}

function rpc(row,{method,params={},id,jsonrpc}) {
  const error=(code,message)=>({jsonrpc:'2.0',id:id??null,error:{code,message}})
  if(jsonrpc!=='2.0'||typeof method!=='string') return error(-32600,'Invalid request')
  if(id===undefined) return
  let result
  switch(method){
    case 'initialize':
      result={protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(params.protocolVersion)?params.protocolVersion:'2025-11-25',
        capabilities:{tools:{}},serverInfo:{name:'twiggy-genie',version:'1.0.0'}}
      break
    case 'ping': result={};break
    case 'tools/list': result={tools};break
    case 'tools/call':
      try {
        const data=invoke(row,params.name,params.arguments??{})
        result={structuredContent:data,content:[{type:'text',text:JSON.stringify(data)}]}
      }catch(e){result={isError:true,content:[{type:'text',text:e.message}]}}
      break
    default:return error(-32601,'Unknown method')
  }
  return {jsonrpc:'2.0',id,result}
}

async function chat(row,body,req,res) {
  check(typeof body.text==='string' && body.text.trim() && body.text.length<=1000,'Enter a short request.')
  check(!busy.has(row.id),'Finish the previous turn first.')
  busy.add(row.id)
  res.writeHead(200,{'Content-Type':'application/x-ndjson','X-Accel-Buffering':'no'})
  const emit=event=>res.write(JSON.stringify(event)+'\n')
  const state=chats.get(row.session)||{}
  chats.set(row.session,state)
  async function call(name,args={}) {
    emit({tool:name})
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/mcp',{
      method:'POST',headers:{authorization:req.headers.authorization,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
      body:JSON.stringify({jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args}})
    })
    const {result}=await response.json()
    check(result,'Session expired.')
    check(!result.isError,result.content[0].text)
    if(name==='add_to_cart'||name==='view_cart') emit({cart:result.structuredContent})
    if(name==='place_order' && result.structuredContent.status==='PLACED') emit({cart:{items:[],total:0}})
    return result.structuredContent
  }
  try{
    const {message,kind}=await reply(body.text,state,JSON.parse(row.data).profile,call)
    for(const delta of message.match(/\S+\s*/g)||[]) {
      emit({delta})
      if(process.env.DB!==':memory:') await new Promise(resolve=>setTimeout(resolve,20))
    }
    emit({kind})
  }catch(e){emit({kind:'error',delta:e.message})}
  finally{busy.delete(row.id);res.end()}
}

export const server=createServer(async(req,res)=>{
  const path=req.url.split('?')[0]
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'")
  function send(data,code=200){
    res.writeHead(code,{'Content-Type':'application/json'})
    res.end(JSON.stringify(data))
  }
  try {
    if(path==='/health') return send({commit:process.env.RENDER_GIT_COMMIT||'local',status:'ready'})
    if(Object.hasOwn(assets,path)){
      res.setHeader('Content-Type',path.endsWith('.webp')?'image/webp':path==='/'?'text/html; charset=utf-8':path.endsWith('.js')?'text/javascript':'text/css')
      if(path.endsWith('.webp')) res.setHeader('Cache-Control','public, max-age=86400')
      return res.end(readFileSync(new URL(assets[path],import.meta.url)))
    }
    if(req.headers.origin && req.headers.origin!==(process.env.PUBLIC_ORIGIN||process.env.RENDER_EXTERNAL_URL) &&
      !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin)) return send({error:'Untrusted origin'},403)
    if(req.method!=='POST' && path!=='/api/events') return send({},405)
    let raw=''
    req.setEncoding('utf8')
    for await(const part of req){raw+=part;check(raw.length<32000,'Request too large')}
    const body=JSON.parse(raw||'{}')
    if(['/api/eval/token','/api/signup','/api/login'].includes(path)) return send(await auth(path,body))
    if(path==='/api/explore'){
      const guest=profile({city:body.city||'Bengaluru',diet:'veg',budget:500})
      return send({restaurants:search(guest,{})})
    }
    const authHeader=req.headers.authorization||''
    const row=/^Bearer /i.test(authHeader)&&find.get(hash(authHeader.slice(7)),Date.now())
    if(!row){res.setHeader('WWW-Authenticate','Bearer');return send({error:'Sign in again.'},401)}
    if(path==='/mcp'){
      const result=rpc(row,body)
      return send(result,result?200:202)
    }
    if(path==='/api/chat') return await chat(row,body,req,res)
    if(path==='/api/logout'){
      db.prepare('UPDATE users SET session=NULL WHERE id=?').run(row.id)
      chats.delete(row.session)
      return send({})
    }
    if(path==='/api/events'){
      res.writeHead(200,{'Content-Type':'text/event-stream','X-Accel-Buffering':'no'})
      res.write(': connected\n\n')
      let previous=''
      const timer=setInterval(()=>{
        const fresh=find.get(row.session,Date.now())
        if(!fresh) return res.end()
        const order=JSON.parse(fresh.data).orders[0]
        if(!order) return
        const data=JSON.stringify({id:order.order_id,status:status(order)})
        if(data!==previous) res.write('data: '+data+'\n\n')
        previous=data
      },1000)
      res.on('close',()=>clearInterval(timer))
      return
    }
    const user=JSON.parse(row.data)
    if(path==='/api/library'){
      return send({saved:user.saved||[],orders:user.orders.map(o=>execute(user,'track_order',{order_id:o.order_id}))})
    }
    if(path==='/api/favourite'){
      check(shops.some(r=>r.city===user.profile.city && r.id===body.id) && typeof body.saved==='boolean','Unknown restaurant')
      const saved=new Set(user.saved)
      if(body.saved) saved.add(body.id)
      else saved.delete(body.id)
      user.saved=[...saved]
      save.run(JSON.stringify(user),row.id)
      return send({saved:user.saved})
    }
    if(path==='/api/switch-restaurant'){
      check(!busy.has(row.id),'Wait for Genie to finish.')
      check(JSON.stringify(user.lines)===JSON.stringify(body.previous),'Cart changed. Check it before switching restaurants.')
      // Validate the new dish against the profile before replacing any stored items.
      check(typeof body.dish_id==='string' && /^D[0-9]{4}$/.test(body.dish_id),'Invalid dish.')
      const next={...user,lines:{},preview:null}
      const result=execute(next,'add_to_cart',{dish_id:body.dish_id,quantity:1})
      check(result.total,'Choose an available dish.')
      save.run(JSON.stringify(next),row.id)
      chats.delete(row.session)
      return send(result)
    }
    if(path==='/api/reorder'){
      check(!busy.has(row.id),'Wait for Genie to finish.')
      check(!Object.keys(user.lines).length,'Clear your current cart before repeating an order.')
      const order=user.orders.find(o=>o.order_id===body.order_id)
      check(order,'No matching order.')
      // Stage the full cart in memory. A failed line leaves the stored cart untouched.
      for(const item of order.items) execute(user,'add_to_cart',{dish_id:item.id,quantity:item.quantity})
      chats.delete(row.session)
      save.run(JSON.stringify(user),row.id)
      return send(execute(user,'view_cart',{}))
    }
    if(path==='/api/profile'){
      if(Object.keys(body).length){
        check(!busy.has(row.id),'Wait for the current turn.')
        user.profile=profile(body)
        user.lines={}
        user.preview=null
        chats.delete(row.session)
        save.run(JSON.stringify(user),row.id)
      }
      return send(user.profile)
    }
    if(path==='/api/add_to_cart'){
      check(!busy.has(row.id),'Wait for Genie to finish.')
      const result=invoke(row,'add_to_cart',body)
      chats.delete(row.session)
      return send(result)
    }
    if(path.startsWith('/api/')) return send(invoke(row,path.slice(5),body))
    send({},404)
  }catch(e){send({error:e.message},400)}
})
if(import.meta.main) server.listen(Number(process.env.PORT||3000),()=>console.log('Twiggy on port '+server.address().port))
