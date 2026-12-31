/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
'use strict';

const assert = require('assert');
const path = require('path');
const {ESLint} = require('eslint');
const gulp = require('gulp');
const through2 = require('through2');
const lint = require('../gulpfile').lint;

describe('ESLint configuration', function() {
  const eslint = new ESLint();
  const libraryFile = path.resolve('lib/lint-fixture.js');
  const cases = {
    indent: 'if (true) {\n foo();\n}',
    eqeqeq: 'if (value == 1) { foo(); }',
    'no-unused-vars': 'const unused = 1;',
    'no-var': 'var value = 1;\nconsole.log(value);',
    'arrow-spacing': 'const f = (x)=>x;\nf(1);',
    'space-before-blocks': 'if (true){ foo(); }',
    'space-before-function-paren': 'function foo () {}\nfoo();',
    'space-in-parens': 'foo( 1 );',
    'object-curly-spacing': 'const x = { a: 1 };\nconsole.log(x);',
    'keyword-spacing': 'if(true) { foo(); }',
    'comma-spacing': 'foo(1,2);',
    'key-spacing': 'const x = {a:1};\nconsole.log(x);',
    'space-infix-ops': 'const x = 1+2;\nconsole.log(x);',
    'array-bracket-spacing': 'const x = [ 1 ];\nconsole.log(x);',
    'block-spacing': 'if (true) {foo();}',
    'brace-style': 'if (true) {\n  foo();\n}\nelse {\n  foo();\n}',
    'func-call-spacing': 'foo (1);',
    'no-trailing-spaces': 'foo();  \n'
  };

  for (const [rule, source] of Object.entries(cases)) {
    it('reports ' + rule + ' as an error', async function() {
      const [result] = await eslint.lintText(source, {filePath: libraryFile});
      assert(result.messages.some(message => message.ruleId === rule && message.severity === 2),
        'Expected an error for ' + rule);
    });
  }

  it('allows intentional null and undefined checks', async function() {
    const [result] = await eslint.lintText(
      'if (value == null || value != null) { foo(); }',
      {filePath: libraryFile}
    );
    assert(!result.messages.some(message => message.ruleId === 'eqeqeq'));
  });

  it('rejects browser-only globals while allowing Node globals', async function() {
    const files = ['lib/lint-fixture.js', 'test-basic/lint-fixture.js', 'test-complete/lint-fixture.js'];
    const source = 'console.log(document, length, location);\nsetTimeout(() => {}, 0);\n';
    for (const file of files) {
      const [result] = await eslint.lintText(source, {filePath: path.resolve(file)});
      const undefinedNames = result.messages
        .filter(message => message.ruleId === 'no-undef' && message.severity === 2)
        .map(message => message.message);
      assert.deepStrictEqual(undefinedNames, [
        '\'document\' is not defined.',
        '\'length\' is not defined.',
        '\'location\' is not defined.'
      ], file);
    }
  });

  it('exempts generated files from formatting, not semantic rules', async function() {
    const source = 'var value = { key: 1 };\nconsole.log(value);';
    const generatedFiles = ['plan-builder-generated.js', 'server-types-generated.js'];
    for (const name of generatedFiles) {
      const [result] = await eslint.lintText(source, {filePath: path.resolve('lib', name)});
      assert(!result.messages.some(message => message.ruleId === 'object-curly-spacing'));
      assert(result.messages.some(message => message.ruleId === 'no-var' && message.severity === 2));
    }
  });

  describe('test directories', function() {
    const testFiles = ['test-basic/lint-fixture.js', 'test-complete/lint-fixture.js'].map(file => path.resolve(file));

    async function lintTest(source) {
      const results = [];
      for (const filePath of testFiles) {
        const [result] = await eslint.lintText(source, {filePath});
        results.push(result);
      }
      return results;
    }

    it('allows Mocha globals, unused callback arguments, and the should binding', async function() {
      const source = 'const should = require(\'should\');\n' +
        'describe(\'suite\', function() {\n' +
        '  it(\'test\', function(done) {\n' +
        '    [1].forEach(function(value, index) {});\n' +
        '    done();\n' +
        '  });\n' +
        '});\n';
      for (const result of await lintTest(source)) {
        assert.deepStrictEqual(result.messages, []);
      }
    });

    it('reports unused variables and undefined references as errors', async function() {
      const source = 'it(\'test\', function() {\n  const unused = 1;\n  missing = 2;\n});\n';
      for (const result of await lintTest(source)) {
        assert(result.messages.some(message => message.ruleId === 'no-unused-vars' && message.severity === 2));
        assert(result.messages.some(message => message.ruleId === 'no-undef' && message.severity === 2));
      }
    });

    it('applies the library formatting rules', async function() {
      for (const result of await lintTest('if (true){ foo( 1 ); }\n')) {
        assert(result.messages.some(message => message.ruleId === 'space-before-blocks' && message.severity === 2));
      }
    });
  });

  it('includes library and test files in the gulp lint task', function() {
    const originalSrc = gulp.src;
    let globs;
    gulp.src = patterns => {
      globs = patterns;
      return originalSrc('lib/optional.js');
    };
    try {
      lint().resume();
    } finally {
      gulp.src = originalSrc;
    }
    assert.deepStrictEqual(globs, ['lib/*.js', 'test-basic/*.js', 'test-complete/*.js']);
  });

  it('fails the gulp lint task for an error', function(done) {
    const originalSrc = gulp.src;
    gulp.src = () => originalSrc('lib/optional.js').pipe(through2.obj((file, encoding, callback) => {
      file.path = libraryFile;
      file.contents = Buffer.from('var value = 1;\nconsole.log(value);\n');
      callback(null, file);
    }));

    let result;
    try {
      result = lint();
    } finally {
      gulp.src = originalSrc;
    }
    result.once('error', error => {
      assert.match(error.message, /Failed with/);
      done();
    });
    result.once('end', () => done(new Error('lint unexpectedly passed')));
    result.resume();
  });
});
