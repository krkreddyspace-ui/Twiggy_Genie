import {chromium} from 'playwright-core'
import {server} from './harness.js'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:'chrome'})
try{
  for(const width of [390,1280]){
    const page=await browser.newPage({viewport:{width,height:844}})
    page.setDefaultTimeout(process.env.DEMO_URL?30000:8000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(process.env.DEMO_URL||'http://127.0.0.1:'+server.address().port)
    await page.getByRole('button',{name:'Sign in'}).click()
    await page.locator('[name=budget]').fill('1000')
    await page.getByText('Continue').click()
    await page.locator('#logout').waitFor()
    await page.locator('.card').first().waitFor()
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.ok(await page.locator('#welcome img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}))
    await page.locator('#query').fill('Mysore Masala Dosa')
    await page.locator('.heart').first().click()
    await page.locator('.heart[aria-pressed=true]').waitFor()
    await page.locator('#saved').click()
    assert.equal(await page.locator('.card').count(),1)
    await page.locator('.card h3 button').first().click()
    await page.locator('#body input').fill('Mysore Masala Dosa')
    await page.locator('#body .add').first().click()
    await page.locator('#body .step').first().waitFor()
    if(width===390){
      await page.locator('#body .dark').click()
      await page.locator('#sidebar.open').waitFor()
      await page.locator('#closeCart').click()
      await page.locator('.card h3 button').first().click()
      await page.locator('#body input').fill('Mysore Masala Dosa')
    }
    await page.locator('#body .step button').nth(1).click()
    await page.locator('#body .step b').filter({hasText:'2'}).first().waitFor()
    await page.locator('#body .step button').first().click()
    await page.locator('#body .step b').filter({hasText:'1'}).first().waitFor()
    await page.locator('#body .step button').first().click()
    await page.locator('#body .step').first().waitFor({state:'detached'})
    await page.locator('#dismiss').click()
    await page.locator('#saved').click()
    await page.getByText('Something spicy under ₹300').click()
    await page.getByText(/Place this order/).waitFor()
    await page.locator('.choices .primary').waitFor()
    assert.match(await page.locator('#total').textContent(),/^₹[1-9]\d*$/)
    if(width===390) await page.locator('.choices .primary').click()
    else {
      await page.locator('#prompt').fill('yes')
      await page.locator('#send').click()
    }
    await page.getByText(/Order placed at/).waitFor()
    await page.locator('#feed').getByText(/Order .+ · placed/).waitFor()
    await page.locator('#orders').click()
    await page.locator('#body .order').first().waitFor()
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{
  await browser.close()
  server.close()
}
