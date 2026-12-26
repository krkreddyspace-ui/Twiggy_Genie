import {check} from './catalog.js'
const str={type:'string'}, bool={type:'boolean'}, num={type:'number'}
const integer=(minimum=0,maximum=1000000)=>({type:'integer',minimum,maximum})
const array=items=>({type:'array',items})
const obj=(properties,required=[],additionalProperties=false)=>({type:'object',properties,required,additionalProperties})
const dish=obj({id:str,name:str,restaurant_id:str,price:num,veg_type:str,allergens:array(str),
  jain_friendly:bool,spice_level:num,rating:num,prep_minutes:num,quantity:num,eta_minutes:num},['id','name','price'])
const cart={items:array(dish),total:num,eta_minutes:num,restaurant:str,address:str}
const order={...cart,order_id:str,status:str,created:num,cancelled:bool,confirmation_id:str}
const filters={query:str,city:str,cuisine:str,veg:bool,diet:{...str,enum:['veg','jain','eggetarian','nonveg']},
  exclude_allergens:array(str),max_price:num,min_rating:num,max_eta:num,min_spice:integer(1,5),max_spice:integer(1,5),restaurant_id:str}
const restaurant=obj({id:str,name:str,city:str,cuisine:str,rating:num,is_open:bool,eta_minutes:num,items:array(dish)},['id','name','items'],true)
const tool=(name,description,inputSchema,outputSchema)=>({name,description,inputSchema,outputSchema})
export const tools=[
  tool('search_restaurants','Open local restaurants with matching safe dishes. Prices in INR, ETA in minutes, spice 1–5.',obj(filters),obj({restaurants:array(restaurant)},['restaurants'])),
  tool('get_menu','Available dishes for a restaurant, filtered by profile.',obj({...filters,restaurant_id:{...str,pattern:'^R[0-9]{3}$'}},['restaurant_id']),obj({items:array(dish)},['items'])),
  tool('add_to_cart','Increment quantity, or set an absolute quantity with set=true. Zero removes. replace_id swaps a line atomically.',
    obj({dish_id:{...str,pattern:'^D[0-9]{4}$'},quantity:integer(0,99),set:bool,replace_id:{...str,pattern:'^D[0-9]{4}$'}},['dish_id']),obj(cart,['total','items'])),
  tool('view_cart','Read current cart.',obj({}),obj(cart,['items','total'])),
  tool('preview_order','Show this summary and wait for explicit approval. ID expires after three minutes.',obj({}),
    obj({...cart,confirmation_id:str,expires_at:num,requires_double_confirmation:bool},['confirmation_id','total','items'])),
  tool('place_order','Only after approval. On CONFIRM_AGAIN ask again and use the new ID.',obj({confirmation_id:str},['confirmation_id']),obj(order,['status'])),
  ...['track_order','cancel_order'].map(name=>tool(name,name==='track_order'?'Read status. Defaults to latest order.':'Cancel before preparation. Defaults to latest order.',obj({order_id:str}),obj(order,['status','order_id'])))
]

export function validate(schema,value) {
  const {type,properties,required,minimum,maximum,pattern}=schema
  if(type==='object') {
    check(value && typeof value==='object' && !Array.isArray(value),'Expected object')
    for(const k of required) check(Object.hasOwn(value,k),'Missing '+k)
    for(const [k,v] of Object.entries(value)){
      if(Object.hasOwn(properties,k)) validate(properties[k],v)
      else check(schema.additionalProperties,'Unexpected field '+k)
    }
  } else if(type==='array') {
    check(Array.isArray(value),'Expected list')
    value.forEach(v=>validate(schema.items,v))
  } else if(type==='integer') check(Number.isInteger(value)&&value>=minimum&&value<=maximum,'Invalid quantity or spice level')
  else check(typeof value===type && (!schema.enum||schema.enum.includes(value)) && (!pattern||new RegExp(pattern).test(value)),'Invalid '+type)
}
