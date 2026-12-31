/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
'use strict';

const assert = require('assert');
const {Readable, PassThrough} = require('stream');
const responder = require('../lib/responder');

describe('response dispatcher stream regressions', function() {
  async function dispatch(contentType, body, outputMode) {
    const response = Readable.from([Buffer.from(body)]);
    response.headers = {'content-type': contentType};
    response.statusCode = 200;

    return new Promise((resolve, reject) => {
      const outputStream = new PassThrough({objectMode: outputMode === 'objectStream'});
      const chunks = [];
      const operation = {
        outputMode,
        outputStream,
        responseType: contentType.startsWith('multipart/') ? 'multipart' : 'single',
        nextMetadataBuffer: null,
        logger: {debug() {}},
        errorListener: reject,
        resolve,
        makeObject(data, headers) {
          headers.pollFirst();
          return data.toString();
        }
      };

      outputStream.on('data', chunk => chunks.push(chunk));
      outputStream.on('error', reject);
      outputStream.on('end', () => resolve(chunks));
      responder.responseDispatcher.call(operation, response);
    });
  }

  const multipart = '--boundary\r\nContent-Type: text/plain\r\n\r\none\r\n' +
    '--boundary\r\nContent-Type: text/plain\r\n\r\ntwo\r\n--boundary--\r\n';

  for (const mode of ['promise', 'chunkedStream', 'objectStream']) {
    it('preserves multipart output in ' + mode, async function() {
      const result = await dispatch('multipart/mixed; boundary=boundary', multipart, mode);
      if (mode === 'chunkedStream') {
        assert.strictEqual(Buffer.concat(result).toString(), 'onetwo');
      } else {
        assert.deepStrictEqual(result, ['one', 'two']);
      }
    });
  }

  for (const mode of ['promise', 'objectStream', 'sequenceStream']) {
    it('preserves JSON sequence output in ' + mode, async function() {
      const result = await dispatch('application/json-seq', '\x1e{"n":1}\n\x1e{"n":2}\n', mode);
      if (mode === 'sequenceStream') {
        assert.strictEqual(Buffer.concat(result).toString(), '\x1e{"n":1}\n\x1e{"n":2}\n');
      } else {
        assert.deepStrictEqual(result, [{n: 1}, {n: 2}]);
      }
    });
  }
});
