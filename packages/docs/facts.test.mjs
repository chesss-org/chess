import assert from 'node:assert/strict'
import { test } from 'node:test'
import { missingCommits, missingNames, unusedEnv, wrongLimits } from './facts.mjs'

test('finds commits that do not exist', () => {
  const text = 'from `abc1234` and `def5678`, not the word `defaced`'
  assert.deepEqual(missingCommits(text, (hash) => hash === 'abc1234'), ['no such commit def5678'])
})

test('finds events and keys that the code does not have', () => {
  const text = 'sends game:end and game:over to user:<id>'
  assert.deepEqual(missingNames(text, "end = 'game:end'"), ['game:over is not in the code'])
})

test('finds env variables nobody reads', () => {
  const sample = 'PORT=1\nSTRIPE_KEY=\nOTEL_SERVICE_NAME=x\n'
  assert.deepEqual(unusedEnv(sample, "get('PORT'); get('MY_STRIPE_KEY_2')"), ['STRIPE_KEY is not used in the code'])
})

test('a limit is the same in the document and in the tool', () => {
  const limits = [{ doc: 'nfr', says: /at most ([\d,]+)/, file: 'config', has: /max: (\d+)/ }]
  const check = (nfr, config) => wrongLimits((file) => ({ nfr, config })[file], limits)
  assert.deepEqual(check('at most 50,000', 'max: 50000'), [])
  assert.match(check('at most 50,000', 'max: 60000')[0], /says 50000, but config has 60000/)
  assert.match(check('no limit', 'max: 60000')[0], /says nothing like/)
})
