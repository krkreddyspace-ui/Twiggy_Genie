import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {server,post} from './harness.js'
import assert from 'node:assert/strict'

const client=new Client({name:'twiggy-smoke',version:'1.0.0'})
try {
  const {token}=await post('/api/eval/token',{diet:'veg',city:'Bengaluru',budget:500})
  const url=new URL('http://127.0.0.1:'+server.address().port+'/mcp')
  await client.connect(new StreamableHTTPClientTransport(url,{requestInit:{headers:{Authorization:'Bearer '+token}}}))
  assert.equal((await client.listTools()).tools.length,8)
  async function call(name,args={}){
    const r=await client.callTool({name,arguments:args})
    assert.ok(!r.isError,r.content[0].text)
    return r.structuredContent
  }
  await call('search_restaurants',{veg:true})
  await call('get_menu',{restaurant_id:'R001'})
  await call('add_to_cart',{dish_id:'D0001'})
  await call('view_cart')
  const {confirmation_id}=await call('preview_order')
  const {order_id}=await call('place_order',{confirmation_id})
  await call('track_order',{order_id})
  await call('cancel_order',{order_id})
  console.log('Official MCP client completed all eight calls.')
}finally{
  await client.close()
  server.close()
}
