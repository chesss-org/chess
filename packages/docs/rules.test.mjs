import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkRules } from './rules.mjs'

const code = "it('should pay once', async () => {})\nit.skip('should wait', () => {})\n"
const check = (page) => checkRules(page, (file) => (file === 'a.test.ts' ? code : undefined)).join('\n')
const rule = (line) => check(`# Rules\n\n- **PAY-1** Paid once.\n${line}\n`)

test('accepts a rule with a real test or a gap', () => {
  assert.equal(rule('  - Test: [a](a.test.ts) `should pay once`'), '')
  assert.equal(rule('  - Gap: no test.'), '')
})

test('reports a rule that nothing protects', () => {
  assert.match(rule(''), /PAY-1: needs a "Test:" or a "Gap:"/)
  assert.match(rule('  - Test: [a](a.test.ts) `should pay twice`'), /PAY-1: no test "should pay twice"/)
  assert.match(rule('  - Test: [a](a.test.ts) `should wait`'), /PAY-1: no test "should wait"/)
  assert.match(rule('  - Test: [a](gone.test.ts) `should pay once`'), /PAY-1: a "Test:" line needs a link/)
  assert.match(rule('  - Test: [a](a.test.ts)'), /PAY-1: a "Test:" line needs a link/)
})

test('reports missing and repeated ids', () => {
  assert.match(check('- Paid once.\n'), /rule without an id/)
  assert.match(check('- **PAY-1** A.\n  - Gap: x.\n- **PAY-1** B.\n  - Gap: x.\n'), /PAY-1: used twice/)
  assert.match(check('# Rules\n'), /no rules found/)
})
