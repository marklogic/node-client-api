/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const http = require('http');
const assert = require('assert');
const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');
const Readable = require('stream').Readable;
const should = require('should');
const marklogic = require('../');
const op = marklogic.planBuilder;

describe('documents.write multipart headers', function() {
  const db = marklogic.createDatabaseClient({
    host: 'localhost',
    port: 1,
    user: 'u',
    password: 'p',
    authType: 'basic'
  });

  describe('documents.write multipart content', function() {
    async function captureWrite(documents) {
      let captured;
      const server = http.createServer(function(request, response) {
        const chunks = [];
        request.on('data', chunk => chunks.push(chunk));
        request.on('end', function() {
          captured = {
            body: Buffer.concat(chunks),
            contentType: request.headers['content-type']
          };
          response.writeHead(204);
          response.end();
        });
      });

      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      let db;
      try {
        db = marklogic.createDatabaseClient({
          host: '127.0.0.1',
          port: server.address().port,
          user: 'u',
          password: 'p',
          authType: 'basic'
        });
        await db.documents.write(documents).result();
        return captured;
      } finally {
        if (db) {
          db.release();
        }
        await new Promise(resolve => server.close(resolve));
      }
    }

    function expectedBody(contentType, parts) {
      const boundary = /boundary="?([^";]+)"?/i.exec(contentType)[1];
      const chunks = [];
      parts.forEach(function(part, index) {
        chunks.push(Buffer.from((index === 0 ? '--' : '\r\n--') + boundary + '\r\n' +
          'Content-Type: ' + part.type + '\r\n' +
          'Content-Disposition: attachment; filename="' + part.uri + '"; category=' + part.category + '\r\n\r\n'));
        chunks.push(Buffer.isBuffer(part.content) ? part.content : Buffer.from(part.content));
      });
      chunks.push(Buffer.from('\r\n--' + boundary + '--'));
      return Buffer.concat(chunks);
    }

    it('preserves metadata, binary bytes and order across mixed and multiple streams', async function() {
      const binary = Buffer.from([0, 255, 13, 10, 128]);
      const result = await captureWrite([{
        uri: '/a-plain.json', contentType: 'application/json',
        collections: ['mixed'], content: '{"key1":"value 1"}'
      }, {
        uri: '/b-stream.png', contentType: 'image/png',
        collections: ['binary'], content: Readable.from([binary.subarray(0, 2), binary.subarray(2)])
      }, {
        uri: '/c-after.txt', contentType: 'text/plain', content: 'after'
      }, {
        uri: '/d-last.txt', contentType: 'text/plain', content: Readable.from(['last', ' stream'])
      }]);
      assert.deepStrictEqual(result.body, expectedBody(result.contentType, [
        {uri: '/a-plain.json', type: 'application/json', category: 'metadata', content: '{"collections":["mixed"]}'},
        {uri: '/a-plain.json', type: 'application/json', category: 'content', content: '{"key1":"value 1"}'},
        {uri: '/b-stream.png', type: 'application/json', category: 'metadata', content: '{"collections":["binary"]}'},
        {uri: '/b-stream.png', type: 'image/png', category: 'content', content: binary},
        {uri: '/c-after.txt', type: 'text/plain', category: 'content', content: 'after'},
        {uri: '/d-last.txt', type: 'text/plain', category: 'content', content: 'last stream'}
      ]));
    });

    for (const streamed of [false, true]) {
      it('preserves ' + (streamed ? 'stream-only' : 'plain-only') + ' batches', async function() {
        const result = await captureWrite(['/first.txt', '/second.txt'].map(function(uri, index) {
          const content = index === 0 ? 'first' : 'second';
          return {uri: uri, contentType: 'text/plain', content: streamed ? Readable.from([content]) : content};
        }));
        assert.deepStrictEqual(result.body, expectedBody(result.contentType, [
          {uri: '/first.txt', type: 'text/plain', category: 'content', content: 'first'},
          {uri: '/second.txt', type: 'text/plain', category: 'content', content: 'second'}
        ]));
      });
    }

    it('sends a plain JSON document with a file stream', async function() {
      const binaryPath = path.join(__dirname, 'data/mlfavicon.png');
      const result = await captureWrite([{
        uri: '/mixed.json', contentType: 'application/json', content: '{"key1":"value 1"}'
      }, {
        uri: '/mixed.png', contentType: 'image/png', content: fs.createReadStream(binaryPath)
      }]);
      assert.deepStrictEqual(result.body, expectedBody(result.contentType, [
        {uri: '/mixed.json', type: 'application/json', category: 'content', content: '{"key1":"value 1"}'},
        {uri: '/mixed.png', type: 'image/png', category: 'content', content: fs.readFileSync(binaryPath)}
      ]));
    });

    it('reports a stream error instead of completing the request', async function() {
      const source = new Readable({
        read() {
          this.destroy(new Error('source failed'));
        }
      });
      await assert.rejects(captureWrite([
        {uri: '/first.txt', contentType: 'text/plain', content: 'first'},
        {uri: '/failed.txt', contentType: 'text/plain', content: source}
      ]), /source failed/);
    });

    it('reports errors from a stream before its turn', async function() {
      const second = new Readable({read() {}});
      const first = new Readable({
        read() {
          second.destroy(new Error('later source failed'));
        }
      });
      await assert.rejects(captureWrite([
        {uri: '/first.txt', contentType: 'text/plain', content: first},
        {uri: '/second.txt', contentType: 'text/plain', content: second}
      ]), /later source failed/);
    });

    it('cancels unfinished streams and handles errors during their shutdown', async function() {
      const second = new Readable({
        read() {},
        destroy(error, callback) {
          setTimeout(() => callback(new Error('shutdown failed')), 20);
        }
      });
      const closed = new Promise(resolve => second.once('close', resolve));
      const first = new Readable({
        read() {
          this.destroy(new Error('first source failed'));
        }
      });

      await assert.rejects(captureWrite([
        {uri: '/first.txt', contentType: 'text/plain', content: first},
        {uri: '/second.txt', contentType: 'text/plain', content: second}
      ]), /first source failed/);
      await closed;
      assert.strictEqual(second.destroyed, true);
      assert.strictEqual(second.listenerCount('error'), 0);
    });

    it('removes handlers from completed streams that stay open', async function() {
      const source = new Readable({
        autoDestroy: false,
        read() {
          this.push('stream'); this.push(null);
        }
      });
      await captureWrite([
        {uri: '/first.txt', contentType: 'text/plain', content: 'plain'},
        {uri: '/second.txt', contentType: 'text/plain', content: source}
      ]);
      assert.strictEqual(source.destroyed, false);
      assert.strictEqual(source.listenerCount('error'), 0);
    });

    it('removes handlers from streams that were already closed', async function() {
      const source = new Readable({read() {}});
      source.destroy();
      await new Promise(resolve => source.once('close', resolve));

      await assert.rejects(captureWrite([
        {uri: '/first.txt', contentType: 'text/plain', content: 'first'},
        {uri: '/closed.txt', contentType: 'text/plain', content: source}
      ]), /already consumed or destroyed/);
      assert.strictEqual(source.listenerCount('end'), 0);
      assert.strictEqual(source.listenerCount('error'), 0);
      assert.strictEqual(source.listenerCount('close'), 0);
    });

    it('removes handlers from streams without a destroy method after request failure', async function() {
      const source = new EventEmitter();
      source.pipe = function() {};
      const first = new Readable({
        read() {
          this.destroy(new Error('first source failed'));
        }
      });

      await assert.rejects(captureWrite([
        {uri: '/first.txt', contentType: 'text/plain', content: first},
        {uri: '/undestroyable.txt', contentType: 'text/plain', content: source}
      ]), /first source failed/);
      assert.strictEqual(source.listenerCount('end'), 0);
      assert.strictEqual(source.listenerCount('error'), 0);
      assert.strictEqual(source.listenerCount('close'), 0);
    });

    it('reports a stream that closes before ending', async function() {
      const source = new Readable({
        read() {
          this.destroy();
        }
      });
      await assert.rejects(captureWrite([
        {uri: '/first.txt', contentType: 'text/plain', content: 'first'},
        {uri: '/second.txt', contentType: 'text/plain', content: source}
      ]), /stream closed before ending/);
    });
  });

  it('rejects CR, LF, NUL, and double quotes in uri and temporalDocument', function() {
    const invalidSuffixes = ['\r', '\n', '\0', '"', '"; filename="y.json'];
    for (const suffix of invalidSuffixes) {
      for (const field of ['uri', 'temporalDocument']) {
        for (const index of [0, 1]) {
          const documents = [{
            uri: '/poc/first.json',
            contentType: 'application/json',
            content: {a: 1}
          }, {
            uri: '/poc/second.json',
            contentType: 'application/json',
            content: {b: 2}
          }];
          documents[index][field] = '/poc/x.json' + suffix;
          assert.throws(function() {
            db.documents.write(documents);
          }, /Content-Disposition values must not contain/);
        }
      }
    }
  });

  it('rejects CR, LF, and NUL in any multipart part header value', function() {
    for (const invalidCharacter of ['\r', '\n', '\0']) {
      const injected = invalidCharacter + 'X-Injected: yes';
      const cases = [
        {uri: '/poc/file.json', contentType: 'application/json' + injected, content: {a: 1}},
        {extension: 'json' + injected, contentType: 'application/json', content: {a: 1}},
        {extension: 'json', directory: '/poc/' + injected, contentType: 'application/json', content: {a: 1}},
        {uri: '/poc/file.json', versionId: '1' + injected, contentType: 'application/json', content: {a: 1}}
      ];
      for (const document of cases) {
        assert.throws(function() {
          db.documents.write([document, {
            uri: '/poc/second.json',
            contentType: 'application/json',
            content: {b: 2}
          }]);
        }, /must not contain/);
      }

      for (const method of ['post', 'put']) {
        assert.throws(function() {
          db.resources[method]({
            name: 'example',
            documents: [{contentType: 'application/json' + injected, content: {a: 1}}]
          });
        }, /must not contain/);
      }
    }
  });

  it('rejects quoted content-disposition parameters in multipart writes', function() {
    const documents = [
      {extension: 'json"', contentType: 'application/json', content: {a: 1}},
      {extension: 'json', directory: '/poc/"files', contentType: 'application/json', content: {a: 1}},
      {uri: '/poc/file.json', versionId: '"1', contentType: 'application/json', content: {a: 1}}
    ];
    for (const document of documents) {
      assert.throws(function() {
        db.documents.write([document, {
          uri: '/poc/second.json',
          contentType: 'application/json',
          content: {b: 2}
        }]);
      }, /Content-Disposition values must not contain/);
    }
  });

  it('rejects semicolons in unquoted content-disposition parameters', function() {
    const documents = [
      {extension: 'json; category=metadata', contentType: 'application/json', content: {a: 1}},
      {extension: 'json', directory: '/poc/; category=metadata', contentType: 'application/json', content: {a: 1}},
      {uri: '/poc/file.json', versionId: '1; category=metadata', contentType: 'application/json', content: {a: 1}}
    ];
    for (const document of documents) {
      assert.throws(function() {
        db.documents.write([document, {
          uri: '/poc/second.json',
          contentType: 'application/json',
          content: {b: 2}
        }]);
      }, /Unquoted Content-Disposition values must not contain semicolons/);
    }
  });

  it('rejects unsafe binding parameter and attachment names', function() {
    for (const invalidCharacter of ['\r', '\n', '\0', '"']) {
      const bindingKey = 'binding' + invalidCharacter;
      assert.throws(function() {
        db.rows.query(op.fromParam(bindingKey, null, op.docColTypes()), null, {
          [bindingKey]: []
        });
      }, /Content-Disposition values must not contain/);

      const invalidAttachmentKey = 'file' + invalidCharacter;
      for (const attachments of [
        {[invalidAttachmentKey]: 'content'},
        [{[invalidAttachmentKey]: 'content'}]
      ]) {
        assert.throws(function() {
          db.rows.query(op.fromParam('bindingParam', null, op.docColTypes()), null, {
            bindingParam: [],
            attachments: attachments
          });
        }, /Content-Disposition values must not contain/);
      }
    }
  });

  it('rejects unsafe part headers in multipart streaming writes', function() {
    for (const invalidCharacter of ['\r', '\n', '\0']) {
      assert.throws(function() {
        // properties selects the chunkedMultipart request type.
        db.documents.createWriteStream({
          uri: '/poc/stream.json',
          properties: {},
          contentType: 'application/json' + invalidCharacter + 'X-Injected: yes'
        });
      }, /must not contain CR, LF, or NUL/);
    }
  });

  it('preserves backslashes and ordinary URI paths unchanged', function(done) {
    const uri = '/poc/file\\name.json';
    const temporalDocument = '/poc/temporal\\name.json';
    let body = '';
    let assertionError;

    const server = http.createServer(function(request, response) {
      request.setEncoding('utf8');
      request.on('data', function(chunk) {
        body += chunk;
      });
      request.on('end', function() {
        try {
          body.should.containEql('filename="/poc/file\\name.json"');
          body.should.containEql('temporal-document="/poc/temporal\\name.json"');
          body.should.containEql('filename="/poc/second; filename=ordinary.json"');
          body.should.not.containEql('%2Fpoc');
        } catch (error) {
          assertionError = error;
        }
        response.writeHead(204);
        response.end();
      });
    });

    server.listen(0, '127.0.0.1', function() {
      const db = marklogic.createDatabaseClient({
        host: '127.0.0.1',
        port: server.address().port,
        user: 'u',
        password: 'p',
        authType: 'basic'
      });

      db.documents.write([{
        uri,
        temporalDocument,
        contentType: 'application/json',
        content: {a: 1}
      }, {
        uri: '/poc/second; filename=ordinary.json',
        contentType: 'application/json',
        content: {b: 2}
      }]).result().then(function() {
        server.close(function() {
          done(assertionError);
        });
      }, function(error) {
        server.close(function() {
          done(assertionError || error);
        });
      });
    });
  });
});
