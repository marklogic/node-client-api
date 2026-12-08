/*
 * Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
 */

/// <reference path="../marklogic.d.ts" />

import assert = require('assert');
import http = require('http');
import type { DatabaseClient } from 'marklogic';

const marklogic: typeof import('marklogic') = require('..');

class CountingAgent extends http.Agent {
  destroyCount = 0;

  destroy(): void {
    this.destroyCount++;
    super.destroy();
  }
}

describe('client release runtime validation', function() {
  const releaseSequences: Array<{
    name: string;
    release: (client: DatabaseClient) => void;
    releaseAgain: (client: DatabaseClient) => void;
  }> = [
    {name: 'client.release twice', release: client => client.release(), releaseAgain: client => client.release()},
    {name: 'releaseClient twice', release: client => marklogic.releaseClient(client), releaseAgain: client => marklogic.releaseClient(client)},
    {name: 'client.release then releaseClient', release: client => client.release(), releaseAgain: client => marklogic.releaseClient(client)},
    {name: 'releaseClient then client.release', release: client => marklogic.releaseClient(client), releaseAgain: client => client.release()}
  ];

  for (const sequence of releaseSequences) {
    it(`safely calls ${sequence.name}`, function() {
      const agent = new CountingAgent();
      const client = marklogic.createDatabaseClient({user: 'test', password: 'test', agent});

      assert.strictEqual(sequence.release(client), undefined);
      assert.strictEqual(agent.destroyCount, 1);
      assert.strictEqual(sequence.releaseAgain(client), undefined);
      assert.strictEqual(agent.destroyCount, 1);
    });
  }
});
