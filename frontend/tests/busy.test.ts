import assert from 'node:assert/strict'
import test from 'node:test'
import { beginBusy, busyWhile, getBusy, getBusyLabel, subscribeBusy } from '../src/lib/busy.ts'

test('nothing is waiting to begin with', () => {
  assert.equal(getBusyLabel(), null)
})

test('the screen stays up until every waiting action has finished', () => {
  const endA = beginBusy('Saving…')
  const endB = beginBusy('Deleting…')
  assert.equal(getBusyLabel(), 'Deleting…')
  endB()
  assert.equal(getBusyLabel(), 'Saving…')
  endA()
  assert.equal(getBusyLabel(), null)
})

test('stopping twice does no harm to another action that is still waiting', () => {
  const endA = beginBusy('A')
  const endB = beginBusy('B')
  endA()
  endA()
  assert.equal(getBusyLabel(), 'B')
  endB()
  assert.equal(getBusyLabel(), null)
})

test('listeners hear about every change, until they stop listening', () => {
  let heard = 0
  const stop = subscribeBusy(() => heard++)
  const end = beginBusy('X')
  end()
  assert.equal(heard, 2)
  stop()
  beginBusy('Y')()
  assert.equal(heard, 2)
})

test('busyWhile waits for the work, and stops even when it fails', async () => {
  let during: string | null = null
  assert.equal(await busyWhile('Working…', async () => ((during = getBusyLabel()), 42)), 42)
  assert.equal(during, 'Working…')
  assert.equal(getBusyLabel(), null)
  await assert.rejects(busyWhile('Failing…', async () => { throw new Error('no') }), /no/)
  assert.equal(getBusyLabel(), null)
})

test('a wait is not instant unless it says so', () => {
  const end = beginBusy('Saving…')
  assert.deepEqual(getBusy(), { label: 'Saving…', instant: false })
  end()
})

test('the screen is instant while any waiting action needs it to be, and the snapshot only changes with the state', () => {
  const quick = beginBusy('Saving…')
  const page = beginBusy('Loading…', true)
  const during = getBusy()
  assert.deepEqual(during, { label: 'Loading…', instant: true })
  assert.equal(getBusy(), during) // the same object until something changes
  page()
  assert.deepEqual(getBusy(), { label: 'Saving…', instant: false })
  quick()
  assert.equal(getBusy(), null)
})
