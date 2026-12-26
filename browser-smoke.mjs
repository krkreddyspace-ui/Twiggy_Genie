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
    await page.getByText('Continue').click()
    await page.getByText('Log out').waitFor()
    await page.getByText('Something spicy under ₹300').click()
    await page.getByText(/Place this order/).waitFor()
    assert.match(await page.locator('#total').textContent(),/^₹[1-9]\d*$/)
    await page.locator('#prompt').fill('yes')
    await page.locator('#send').click()
    await page.getByText(/Order placed at/).waitFor()
    await page.getByText(/Order .+ · placed/).waitFor()
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{
  await browser.close()
  server.close()
}
