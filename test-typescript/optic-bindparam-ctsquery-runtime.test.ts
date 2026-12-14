/*
 * Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
 */

/// <reference path="../marklogic.d.ts" />

/**
 * Runtime smoke tests for MLE-29889.
 *
 * Covers plan construction and exported placeholder shapes.
 * No MarkLogic server connection required; request tests mock the transport.
 *
 * Run with: npm run test:compile && npx mocha test-typescript/optic-bindparam-ctsquery-runtime.test.js
 */

import should = require('should');
const marklogic = require('../lib/marklogic.js');
const requester = require('../lib/requester.js');

const op = marklogic.planBuilder;

// Recursively find a node with the given ns and fn anywhere in an exported plan tree.
function findNode(obj: any, ns: string, fn: string): any {
  if (obj === null || typeof obj !== 'object') { return null; }
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findNode(item, ns, fn);
      if (found) { return found; }
    }
    return null;
  }
  if (obj.ns === ns && obj.fn === fn) { return obj; }
  for (const key of Object.keys(obj)) {
    const found = findNode(obj[key], ns, fn);
    if (found) { return found; }
  }
  return null;
}

describe('Optic parameter smoke tests (no server)', function() {

  it('does not expose the unsupported bindParam method on plans', function() {
    const plans = [
      op.fromView('s', 'v'),
      op.fromView('s', 'v').where(op.eq(op.col('name'), op.param('name'))),
      op.fromSearchDocs(op.cts.param('query')).select(['uri'])
    ];
    plans.forEach((plan: { bindParam?: unknown; export(): unknown }) => {
      should(typeof plan.bindParam).equal('undefined');
      should.not.exist(findNode(plan.export(), 'op', 'bind-param'));
    });
  });

  describe('rows.query binding request construction', function() {
    let originalStartRequest: typeof requester.startRequest;
    let operation: { options: { path: string }; requestBody: string };
    const expected = { rows: [{ uri: { value: '/example.json' } }] };
    const db = marklogic.createDatabaseClient({
      host: 'localhost', port: 8000, user: 'test-user', password: 'test-password'
    });

    beforeEach(function() {
      originalStartRequest = requester.startRequest;
      requester.startRequest = function(requestOperation: typeof operation) {
        operation = requestOperation;
        return { result: () => Promise.resolve(expected) };
      };
    });

    afterEach(function() {
      requester.startRequest = originalStartRequest;
    });

    after(function() {
      db.release();
    });

    it('sends typed scalar values as request parameters', async function() {
      const plan = op.fromLiterals([{a: 'cat'}, {a: 'dog'}])
        .where(op.eq(op.col('a'), op.param('animal')));
      const response = await db.rows.query(plan, {
        bindings: { animal: { value: 'cat', type: 'string' } }
      });

      response.should.equal(expected);
      should(new URL('http://localhost' + operation.options.path).searchParams.get('bind:animal:string')).equal('cat');
      const exported = JSON.parse(operation.requestBody);
      findNode(exported, 'op', 'param').args[0].should.equal('animal');
      should.not.exist(findNode(exported, 'op', 'bind-param'));
    });

    for (const bindingLocation of ['options', 'third argument']) {
      it('substitutes a CTS query supplied through the ' + bindingLocation, async function() {
        const plan = op.fromSearchDocs(op.param('q'));
        const query = op.cts.wordQuery('trumpet');
        const response = bindingLocation === 'options'
          ? await db.rows.query(plan, { bindings: { q: query } })
          : await db.rows.query(plan, null, { q: query });

        response.should.equal(expected);
        new URL('http://localhost' + operation.options.path).searchParams.has('bind:q').should.equal(false);
        const exported = JSON.parse(operation.requestBody);
        const search = findNode(exported, 'op', 'from-search-docs');
        search.args[0].should.deepEqual({ ns: 'cts', fn: 'word-query', args: ['trumpet'] });
        should.not.exist(findNode(exported, 'op', 'param'));
        should.not.exist(findNode(exported, 'op', 'bind-param'));
        findNode(plan.export(), 'op', 'param').args[0].should.equal('q');
      });
    }
  });

  // ─── cts.param() as direct sub-query of composite CTS functions ───────

  describe('cts.param() valid as direct sub-query of composite CTS functions', function() {

    it('op.cts.orQuery([wordQuery, cts.param()]) does not throw', function() {
      should.doesNotThrow(() => {
        op.cts.orQuery([op.cts.wordQuery('dog'), op.cts.param('q')]);
      });
    });

    it('exported plan contains {ns:"cts", fn:"param", args:["q"]} nested inside or-query', function() {
      const plan = op.fromView('s', 'v').where(
        op.cts.orQuery([op.cts.wordQuery('dog'), op.cts.param('q')])
      );
      const exported = plan.export();
      const paramNode = findNode(exported, 'cts', 'param');
      should.exist(paramNode, 'expected a cts.param node in the exported plan');
      paramNode.ns.should.equal('cts');
      paramNode.fn.should.equal('param');
      paramNode.args[0].should.equal('q');
    });

    it('op.cts.andQuery([collectionQuery, cts.param()]) does not throw', function() {
      should.doesNotThrow(() => {
        op.cts.andQuery([op.cts.collectionQuery('/c'), op.cts.param('q')]);
      });
    });

  });

  // ─── fromSearchDocs / fromSearch / where accept op.param() ──────

  describe('op.param() accepted by fromSearchDocs, fromSearch, where', function() {

    it('op.fromSearchDocs(op.param("inputQuery")) does not throw', function() {
      should.doesNotThrow(() => {
        op.fromSearchDocs(op.param('inputQuery'));
      });
    });

    it('op.fromSearch(op.param("inputQuery")) does not throw', function() {
      should.doesNotThrow(() => {
        op.fromSearch(op.param('inputQuery'));
      });
    });

    it('.where(op.param("whereQuery")) does not throw', function() {
      should.doesNotThrow(() => {
        op.fromView('s', 'v').where(op.param('whereQuery'));
      });
    });

    it('fromSearchDocs(op.param("q")) exports {ns:"op", fn:"param", args:["q"]} at query arg', function() {
      const plan = op.fromSearchDocs(op.param('q')).select(['uri', 'doc']);
      const exported = plan.export();
      const fsNode = findNode(exported, 'op', 'from-search-docs');
      should.exist(fsNode, 'expected from-search-docs node in exported plan');
      const queryArg = fsNode.args[0];
      queryArg.ns.should.equal('op');
      queryArg.fn.should.equal('param');
      queryArg.args[0].should.equal('q');
    });

  });

  // ─── fromSearchDocs / fromSearch / where accept op.cts.param() ───────

  describe('op.cts.param() accepted by fromSearchDocs, fromSearch, where', function() {

    it('op.fromSearchDocs(op.cts.param("inputQuery")) does not throw', function() {
      should.doesNotThrow(() => {
        op.fromSearchDocs(op.cts.param('inputQuery'));
      });
    });

    it('op.fromSearch(op.cts.param("inputQuery")) does not throw', function() {
      should.doesNotThrow(() => {
        op.fromSearch(op.cts.param('inputQuery'));
      });
    });

    it('.where(op.cts.param("whereQuery")) does not throw', function() {
      should.doesNotThrow(() => {
        op.fromView('s', 'v').where(op.cts.param('whereQuery'));
      });
    });

    it('fromSearchDocs(op.cts.param("q")) exports {ns:"cts", fn:"param", args:["q"]} at query arg', function() {
      const plan = op.fromSearchDocs(op.cts.param('q')).select(['uri', 'doc']);
      const exported = plan.export();
      const fsNode = findNode(exported, 'op', 'from-search-docs');
      should.exist(fsNode, 'expected from-search-docs node in exported plan');
      const queryArg = fsNode.args[0];
      queryArg.ns.should.equal('cts');
      queryArg.fn.should.equal('param');
      queryArg.args[0].should.equal('q');
    });

    it('fromSearch(op.cts.param("q")) exports {ns:"cts", fn:"param", args:["q"]} at query arg', function() {
      const plan = op.fromSearch(op.cts.param('q'));
      const exported = plan.export();
      const fsNode = findNode(exported, 'op', 'from-search');
      should.exist(fsNode, 'expected from-search node in exported plan');
      const queryArg = fsNode.args[0];
      queryArg.ns.should.equal('cts');
      queryArg.fn.should.equal('param');
      queryArg.args[0].should.equal('q');
    });

    it('.where(op.cts.param("q")) exports {ns:"cts", fn:"param", args:["q"]} in where clause', function() {
      const plan = op.fromView('s', 'v').where(op.cts.param('q'));
      const exported = plan.export();
      const whereNode = findNode(exported, 'op', 'where');
      should.exist(whereNode, 'expected where node in exported plan');
      const queryArg = whereNode.args[0];
      queryArg.ns.should.equal('cts');
      queryArg.fn.should.equal('param');
      queryArg.args[0].should.equal('q');
    });

  });

});
