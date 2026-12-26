import restaurants from './data/restaurants.json' with {type:'json'}
import dishes from './data/dishes.json' with {type:'json'}

export function check(ok, message) {
  if (!ok) throw new Error(message)
}

// Keep free-form vendor copy out of both the agent and MCP responses.
export const shops = restaurants.map(({description, ...shop}) => shop)
export const menu = new Map(dishes.map(d => [d.id,d]))
export const cities = [...new Set(shops.map(r => r.city))]
const tags = new Set(dishes.flatMap(d => d.allergens))
export function allergy(value) {
  const key = value.toLowerCase().trim().replace(/[ -]/g,'_').replace(/s$/,'')
  const name = ({milk:'dairy',groundnut:'peanut',soya:'soy',prawn:'shellfish',cashew:'tree_nut',almond:'tree_nut'})[key] || key
  check(tags.has(name), 'Unsupported allergen. Choose '+[...tags].join(', '))
  return name
}

export function profile({city,diet,allergens=[],budget=500,address,lat,lng}) {
  city = cities.find(c => c.toLowerCase()===String(city).toLowerCase())
  check(city && ['veg','nonveg','jain','eggetarian'].includes(diet),'Choose a supported city and diet')
  check(Number.isSafeInteger(budget) && budget>0 && Array.isArray(allergens),'Invalid budget or allergens')
  check(!address || typeof address==='string' && address.length<=250,'Invalid address')
  const local = shops.filter(r=>r.city===city)
  const mean = key => local.reduce((sum,r)=>sum+r[key],0)/local.length
  if (lat==null && lng==null) [lat,lng]=[mean('lat'),mean('lng')]
  check(Number.isFinite(lat) && Math.abs(lat)<=90 && Number.isFinite(lng) && Math.abs(lng)<=180,'Invalid coordinates')
  return {city,diet,allergens:allergens.map(allergy),budget,address:address||city,lat,lng}
}

export function allowed(d,p) {
  if (p.diet==='jain' && !d.jain_friendly) return false
  if (p.diet!=='nonveg' && d.veg_type!=='veg' && !(p.diet==='eggetarian' && d.veg_type==='egg')) return false
  return !p.allergens.some(a=>d.allergens.includes(a) ||
    a==='egg' && d.veg_type==='egg' ||
    a==='shellfish' && /prawn|crab|shrimp/i.test(d.name) ||
    a==='dairy' && /paneer|butter|cheese|lassi|malai|curd/i.test(d.name))
}

export function travel(r,p) {
  const rad = Math.PI/180
  const a = Math.sin((p.lat-r.lat)*rad/2)**2 +
    Math.cos(p.lat*rad)*Math.cos(r.lat*rad)*Math.sin((p.lng-r.lng)*rad/2)**2
  const km = 12742*Math.asin(Math.min(1,Math.sqrt(a)))
  return Math.ceil(km*60/25)
}

export function search(p,f) {
  const extra = {diet:f.diet || (f.veg?'veg':'nonveg'),allergens:(f.exclude_allergens||[]).map(allergy)}
  const q = f.query?.toLowerCase() || ''
  const hits = []
  for (const r of shops) {
    if (r.city!==p.city || !r.is_open || f.restaurant_id && f.restaurant_id!==r.id) continue
    if (f.city && f.city.toLowerCase()!==p.city.toLowerCase()) continue
    if (f.cuisine && !r.cuisine.toLowerCase().includes(f.cuisine.toLowerCase())) continue
    if (r.rating < (f.min_rating||0)) continue
    const minutes = travel(r,p)
    const items = dishes.filter(d=>d.restaurant_id===r.id && allowed(d,p) && allowed(d,extra)
      && (!f.veg || d.veg_type==='veg')
      && [d.name,r.name,r.cuisine].some(s=>s.toLowerCase().includes(q))
      && d.price<=Math.min(p.budget,f.max_price??Infinity)
      && d.spice_level>=(f.min_spice??1) && d.spice_level<=(f.max_spice??5)
      && d.prep_minutes+minutes<=(f.max_eta??Infinity))
      .map(d=>({...d,eta_minutes:d.prep_minutes+minutes}))
      .sort((a,b)=>b.rating-a.rating || a.price-b.price)
    if (items.length) hits.push({...r,eta_minutes:Math.min(...items.map(d=>d.eta_minutes)),items})
  }
  return hits.sort((a,b)=>b.rating-a.rating)
}
