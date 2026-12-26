import {once} from 'node:events'
process.env.DB=':memory:'
delete process.env.OPENAI_API_KEY
if(!process.env.TEST_LOCAL_MODEL) delete process.env.OLLAMA_URL
export const {server}=await import('./server.js')
server.listen(0,'127.0.0.1')
await once(server,'listening')
export async function post(path,body={},token=''){
  const r=await fetch('http://127.0.0.1:'+server.address().port+path,{method:'POST',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
    body:JSON.stringify(body)})
  if(path==='/api/chat' && r.ok){
    const events=(await r.text()).trim().split('\n').map(JSON.parse)
    return {kind:events.at(-1).kind,calls:events.filter(e=>e.tool).map(e=>e.tool),message:events.map(e=>e.delta||'').join('')}
  }
  return r.status===202?null:r.json()
}
export async function client(profile){
  const {token}=await post('/api/eval/token',profile)
  return (name,args={})=>post('/api/'+name,args,token)
}
