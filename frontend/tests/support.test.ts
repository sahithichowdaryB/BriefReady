import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanSupport, hasSupport, telHref } from '../src/lib/supportDetails.ts'

test('good details are kept, tidied', () => {
  assert.deepEqual(
    cleanSupport({ email: '  help@example.com ', phone: '+44 20 7946 0000', hours: 'Mon  to  Fri,  9 to 5', url: 'https://example.com/help' }),
    { email: 'help@example.com', phone: '+44 20 7946 0000', hours: 'Mon to Fri, 9 to 5', url: 'https://example.com/help' },
  )
})

test('anything left empty or missing is null, and nothing is shown', () => {
  const none = cleanSupport({ email: '', phone: '   ' })
  assert.deepEqual(none, { email: null, phone: null, hours: null, url: null })
  assert.equal(hasSupport(none), false)
  assert.equal(hasSupport(cleanSupport({ hours: 'Weekdays' })), true)
})

test('a malformed email is dropped', () => {
  for (const bad of ['not an email', 'a@b', '@example.com', 'a b@example.com', '<x>@example.com', 'a@@example.com']) {
    assert.equal(cleanSupport({ email: bad }).email, null, bad)
  }
})

test('a phone number must look like one', () => {
  assert.equal(cleanSupport({ phone: '(020) 7946-0000' }).phone, '(020) 7946-0000')
  for (const bad of ['call me', '12', 'javascript:alert(1)', '+']) assert.equal(cleanSupport({ phone: bad }).phone, null, bad)
})

test('the dial link keeps only digits and a leading +', () => {
  assert.equal(telHref('+44 (20) 7946-0000'), 'tel:+442079460000')
})

test('a web link must be http or https, so nothing can run code', () => {
  assert.equal(cleanSupport({ url: 'https://example.com' }).url, 'https://example.com/')
  assert.equal(cleanSupport({ url: 'http://example.com/help' }).url, 'http://example.com/help')
  for (const bad of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'ftp://example.com', 'example.com', 'mailto:a@b.co']) {
    assert.equal(cleanSupport({ url: bad }).url, null, bad)
  }
})

test('absurdly long values are dropped', () => {
  assert.equal(cleanSupport({ hours: 'x'.repeat(200) }).hours, null)
  assert.equal(cleanSupport({ email: `${'a'.repeat(200)}@example.com` }).email, null)
})
