const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const path = require('node:path')

async function run() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('https://**/*', route => route.abort())
    await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href)
    const click = id => page.locator('#'+id).click()
    const type = async (field, value, buttons) => {
      await click(field)
      for (const ch of value) {
        if (buttons) await page.getByRole('button',{name:ch,exact:true}).click()
        else await page.keyboard.press(ch)
      }
    }
    for (const [percent, expression, expected, buttons] of [
      ['17','47.(25-0.4)*2','393.108',true],
      ['17','47.(25-0.4)*2','393.108'],
      ['17','47*(25-0.4)*2','393.108'],
      ['17','47(25-0.4)*2','393.108'],
      ['17','47.5*(25-0.4)*2','397.290'],
      ['12.5','80','10.000'],
      ['0','47','0.000'],
      ['17','47.25','8.033'],
      ['','2(3+4)','14.000'],
      ['','(1+2)(4-1)','9.000'],
      ['','1/0','Error'],
      ['','2*(3+','Error']
    ]) {
      await click('c')
      if (percent) {
        await click('percent')
        await type('inputpercent',percent,buttons)
      }
      await type(percent?'inputpercentfrom':'input1',expression,buttons)
      if (buttons) await click('submit')
      else await page.keyboard.press('Enter')
      const actual = await page.inputValue('#input1')
      console.log(percent,expression,actual,errors)
      assert.equal(actual,expected)
    }
    await click('c')
    for (const ch of '17%47.(25-0.4)*2') await page.keyboard.press(ch)
    await page.keyboard.press('Enter')
    assert.equal(await page.inputValue('#input1'),'393.108')
    await click('c')
    await type('input1','47.(25-0.4)*2')
    await click('percent')
    await type('inputpercent','17')
    await click('submit')
    assert.equal(await page.inputValue('#input1'),'393.108')
    await click('c')
    await click('square-root')
    await click('square-root')
    await type('input1','81')
    await click('submit')
    assert.equal(await page.inputValue('#input1'),'3.000')
    await click('c')
    await click('pi')
    await click('submit')
    assert.equal(await page.inputValue('#input1'),'3.142')
    assert.deepEqual(errors,[])
    console.log('16 checks passed')
  } finally { await browser.close() }
}
run().catch(error=>{console.error(error);process.exitCode=1})
