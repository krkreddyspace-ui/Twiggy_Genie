import {randomUUID} from 'node:crypto'
import {allowed, check, menu, search, shops, travel} from './catalog.js'

const states = ['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED']
export function status(order, now=Date.now()) {
  return order.cancelled ? 'CANCELLED' : states[Math.min(4,Math.floor((now-order.created)/15000))]
}

function summarize(profile,lines) {
  const items = []
  let total=0, eta_minutes=0, restaurant
  for (const [id,quantity] of Object.entries(lines)) {
    const d = menu.get(id)
    check(d && allowed(d,profile),'Dish unavailable under your diet or allergy settings.')
    const r = shops.find(r=>r.id===d.restaurant_id)
    check(r.is_open && r.city===profile.city,'Restaurant is closed or outside your city.')
    check(!restaurant || restaurant.id===r.id,'Choose one restaurant per cart.')
    check(quantity>0 && quantity<=99,'Quantity must be between 1 and 99.')
    restaurant=r
    total+=quantity*d.price
    eta_minutes=Math.max(eta_minutes,d.prep_minutes+travel(r,profile))
    items.push({...d,quantity})
  }
  check(total<=profile.budget,'Cart exceeds your ₹'+profile.budget+' budget. Reduce quantity or change your profile.')
  return {items,total,eta_minutes,restaurant:restaurant?.name||'',address:profile.address}
}

// Run inside a single SQLite transaction. Clients never supply totals, prices or user IDs.
export function execute(user,name,a) {
  const {profile,lines,orders,preview}=user
  switch(name) {
    case 'search_restaurants':
      return {restaurants:search(profile,a)}
    case 'get_menu':
      return {items:search(profile,a)[0]?.items||[]}
    case 'add_to_cart': {
      const next={...lines}
      if(a.replace_id) {
        check(next[a.replace_id],'Choose an item already in the cart.')
        delete next[a.replace_id]
      }
      const qty=a.quantity??1
      if(qty===0) delete next[a.dish_id]
      else next[a.dish_id]=(a.set?0:next[a.dish_id]||0)+qty
      const cart=summarize(profile,next)
      user.lines=next
      user.preview=null
      return cart
    }
    case 'view_cart':
      return summarize(profile,lines)
    case 'preview_order': {
      const cart=summarize(profile,lines)
      check(cart.total,'Your cart is empty.')
      user.preview={id:randomUUID(),expires:Date.now()+180000,snapshot:JSON.stringify(cart),second:false}
      return {...cart,confirmation_id:user.preview.id,expires_at:user.preview.expires,requires_double_confirmation:cart.total>2000}
    }
    case 'place_order': {
      const cart=summarize(profile,lines)
      check(preview && preview.id===a.confirmation_id && preview.expires>Date.now()
        && preview.snapshot===JSON.stringify(cart),'Preview this cart again. Confirmation missing, stale or expired.')
      if(cart.total>2000 && !preview.second) {
        preview.second=true
        preview.id=randomUUID()
        return {status:'CONFIRM_AGAIN',confirmation_id:preview.id,total:cart.total}
      }
      const order={...cart,order_id:randomUUID(),created:Date.now()}
      orders.unshift(order)
      user.preview=null
      user.lines={}
      return {...order,status:'PLACED'}
    }
    case 'track_order':
    case 'cancel_order': {
      const order=a.order_id?orders.find(o=>o.order_id===a.order_id):orders[0]
      check(order,'No matching order.')
      if(name==='cancel_order') {
        check(['PLACED','ACCEPTED'].includes(status(order)),'Cancellation is only possible before preparation.')
        order.cancelled=true
      }
      return {...order,status:status(order)}
    }
    default: throw Error('Unknown tool')
  }
}
