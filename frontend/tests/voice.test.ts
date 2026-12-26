import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appendTranscript, audioFormat, audioProblem, transcribe } from '../src/lib/voice.ts'

const file = (name: string, size = 10) => ({ name, size, type: '' }) as unknown as File

test('only audio formats the server accepts are allowed', () => {
  assert.equal(audioFormat('Call.MP3'), 'mp3')
  assert.equal(audioFormat('voice note.opus'), 'opus')
  assert.equal(audioFormat('notes.txt'), null)
  assert.equal(audioFormat('noextension'), null)
  assert.match(audioProblem(file('a.exe'))!, /not supported/)
  assert.match(audioProblem(file('a.mp3', 0))!, /empty/)
  assert.match(audioProblem(file('a.mp3', 26 * 1024 * 1024))!, /larger/)
  assert.equal(audioProblem(file('a.mp3')), null)
})

test('a transcript goes after what is already in the box', () => {
  assert.equal(appendTranscript('', 'Hello'), 'Hello')
  assert.equal(appendTranscript('Email text  \n', 'Hello'), 'Email text\n\nHello')
})

test('transcribe waits until the job is done', async () => {
  const states = ['pending', 'pending', 'done'] as const
  let i = 0
  const text = await transcribe(
    file('call.m4a'),
    {
      start: async (_f, format) => {
        assert.equal(format, 'm4a')
        return { job_id: 'j1' }
      },
      progress: async () => ({ status: states[i++], text: 'We need a website.', detail: '' }),
    },
    { sleep: async () => {} },
  )
  assert.equal(text, 'We need a website.')
  assert.equal(i, 3)
})

test('transcribe reports a failed job and gives up when it takes too long', async () => {
  await assert.rejects(
    transcribe(file('c.mp3'), { start: async () => ({ job_id: 'j' }), progress: async () => ({ status: 'failed', text: '', detail: 'No speech was found in this recording.' }) }, { sleep: async () => {} }),
    /No speech/,
  )
  await assert.rejects(
    transcribe(file('c.mp3'), { start: async () => ({ job_id: 'j' }), progress: async () => ({ status: 'pending', text: '', detail: '' }) }, { sleep: async () => {}, everyMs: 1000, maxMs: 3000 }),
    /too long/,
  )
  await assert.rejects(transcribe(file('c.txt'), { start: async () => ({ job_id: 'j' }), progress: async () => ({ status: 'pending', text: '', detail: '' }) }), /not supported/)
})
