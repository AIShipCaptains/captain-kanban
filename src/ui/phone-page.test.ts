import { assert, test } from 'orca/testing'
import { phonePageHtml, type PhoneView } from './setup'

const off: PhoneView = { on: false, url: null, error: null, busy: false, copied: false }

test('the phone page names the computer it changes, and where to go for another', () => {
  assert.match(phonePageHtml('', off, 'Laptop'), /For <b>Laptop<\/b>, this computer\./)
  assert.match(phonePageHtml('', off, 'Laptop', ['Studio <1>']), /For <b>Laptop<\/b>\. To use Studio &lt;1&gt; instead, turn it on in Orca on that computer itself\./)
  assert.ok(!phonePageHtml('', off).includes('on-computer'), 'nothing until the name is known')
})
