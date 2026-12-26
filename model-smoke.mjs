import assert from 'node:assert/strict'

process.env.TEST_LOCAL_MODEL='1'
process.env.OLLAMA_URL ||= 'http://127.0.0.1:11434'
const {server,client}=await import('./harness.js')
try {
  const api=await client({diet:'veg',city:'Bengaluru',allergens:['peanut'],budget:500})
  // A description without a menu keyword forces an actual model call.
  const answer=await api('chat',{text:'Please order steamed fermented lentil cakes'})
  console.log(answer)
  assert.equal(answer.kind,'preview')
  const cart=await api('view_cart')
  assert.match(cart.items[0].name,/idli/i)
  assert.equal(cart.items[0].veg_type,'veg')
  assert.ok(!cart.items[0].allergens.includes('peanut'))
  assert.ok((await api('track_order')).error)
} finally {
  server.close()
}
