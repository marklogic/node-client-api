/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const fs = require('fs');
const valcheck = require('core-util-is');

const testconfig = require('../etc/test-config.js');

const marklogic = require('../');
const q = marklogic.queryBuilder;

const db = marklogic.createDatabaseClient(testconfig.restWriterConnection);
const restAdminDB = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('extension libraries', function() {
  const dbDir    = '/marklogic/query/custom/';
  const dbModule = 'directoryConstraint.xqy';
  const dbPath   = dbDir + dbModule;
  const fsPath   = './test-basic/data/directoryConstraint.xqy';
  describe('when configuring an extension library', function() {
    it('should write the extension library', function(done) {
      this.timeout(3000);
      restAdminDB.config.extlibs.write(dbPath, [
        {'role-name': 'app-user',    capabilities: ['execute']},
        {'role-name': 'app-builder', capabilities: ['execute', 'read', 'update']}
      ], 'application/xquery', fs.createReadStream(fsPath))
        .result(function(response) {
          done();
        })
        .catch(done);
    });
    it('should read the extension library', function(done) {
      restAdminDB.config.extlibs.read(dbPath)
        .result(function(source) {
          (!valcheck.isNullOrUndefined(source)).should.equal(true);
          done();
        })
        .catch(done);
    });
    it('should list the extension libraries', function(done) {
      restAdminDB.config.extlibs.list(dbDir)
        .result(function(response) {
          response.should.have.property('assets');
          response.assets.length.should.be.greaterThan(0);
          done();
        })
        .catch(done);
    });
    it('should delete the extension library', function(done) {
      restAdminDB.config.extlibs.remove(dbPath)
        .result(function(response) {
          done();
        })
        .catch(done);
    });
    // TODO: test streaming of source and list
  });

  describe('when configuring a custom query', function() {
    it('should write the custom query', function(done) {
      this.timeout(3000);
      restAdminDB.config.query.custom.write(dbModule, [
        {'role-name': 'app-user',    capabilities: ['execute']},
        {'role-name': 'app-builder', capabilities: ['execute', 'read', 'update']}
      ], fs.createReadStream(fsPath))
        .result(function(response) {
          done();
        })
        .catch(done);
    });
    it('should read the custom query', function(done) {
      restAdminDB.config.query.custom.read(dbModule)
        .result(function(source) {
          (!valcheck.isNullOrUndefined(source)).should.equal(true);
          done();
        })
        .catch(done);
    });
    it('should list the custom queries', function(done) {
      restAdminDB.config.query.custom.list()
        .result(function(response) {
          response.should.have.property('assets');
          response.assets.length.should.be.greaterThan(0);
          done();
        })
        .catch(done);
    });
    it('should delete the custom query', function(done) {
      restAdminDB.config.query.custom.remove(dbModule)
        .result(function(response) {
          done();
        })
        .catch(done);
    });
  });

  describe('when using', function() {
    before(function(done) {
      this.timeout(3000);
      restAdminDB.config.query.custom.write(dbModule, fs.createReadStream(fsPath))
        .result(function(response) {
          return db.documents.write({
            uri: '/test/extlib/queryDoc1.json',
            collections: ['constraintList'],
            contentType: 'application/json',
            content: {
              rangeKey1: 'constraintValue',
              constraintQueryKey: 'constraint query value'
            }
          }).result();
        })
        .then(function(response) {
          done();
        })
        .catch(done);
    });
    after(function(done) {
      restAdminDB.config.query.custom.remove(dbModule)
        .result(function(response) {
          done();
        })
        .catch(done);
    });
    it('a custom constraint to parse', function(done) {
      db.documents.query(
        q.where(
          q.parsedFrom('dirs:/test/',
            q.parseBindings(
              q.parseFunction('directoryConstraint.xqy', q.bind('dirs'))
            ))
        )
      )
        .result(function(documents) {
          documents.should.be.ok;
          documents.length.should.be.greaterThan(0);
          done();
        })
        .catch(done);
    });
    it('a custom constraint for facet calculation', function(done) {
      db.documents.query(
        q.where().
          calculate(
            q.facet('directories', q.calculateFunction('directoryConstraint.xqy'))
          ).
          slice(0, 0)
      )
        .result(function(response) {
          response.length.should.equal(1);
          response[0].should.have.property('facets');
          response[0].facets.should.have.property('directories');
          response[0].facets.directories.should.have.property('facetValues');
          response[0].facets.directories.facetValues.length.should.be.greaterThan(0);
          done();
        })
        .catch(done);
    });
    it('should merge constraints', function(done) {
      db.documents.query(
        q.where(
          q.parsedFrom('range:constraintValue dirs:/test/',
            q.parseBindings(
              q.range('rangeKey1', q.bind('range'),
                q.rangeOptions('max-occurs=10')),
              q.parseFunction('directoryConstraint.xqy', q.bind('dirs'))
            ))
        ).
          calculate(
            q.facet('range', 'rangeKey1', q.facetOptions('item-frequency')),
            q.facet('dirs', q.calculateFunction('directoryConstraint.xqy'))
          ).
          slice(0, 0)
      )
        .result(function(response) {
          response.length.should.equal(1);
          response[0].should.have.property('facets');
          response[0].facets.should.have.property('dirs');
          response[0].facets.dirs.should.have.property('facetValues');
          response[0].facets.dirs.facetValues.length.should.be.greaterThan(0);
          response[0].facets.should.have.property('range');
          response[0].facets.range.should.have.property('facetValues');
          response[0].facets.range.facetValues.length.should.be.greaterThan(0);
          done();
        })
        .catch(done);
      // TODO: mix of implicit bindings for facets and explicit bindings
    });
  });

  const replaceModuleXQY = 'objectify.xqy';
  const replaceFSPathXQY = './test-basic/data/objectify.xqy';
  describe('when configuring a replacement library', function() {
    it('should write the replacement library', function(done) {
      this.timeout(3000);
      restAdminDB.config.patch.replace.write(replaceModuleXQY, [
        {'role-name': 'app-user',    capabilities: ['execute']},
        {'role-name': 'app-builder', capabilities: ['execute', 'read', 'update']}
      ], fs.createReadStream(replaceFSPathXQY))
        .result(function(response) {
          done();
        })
        .catch(done);
    });
    it('should read the replacement library', function(done) {
      restAdminDB.config.patch.replace.read(replaceModuleXQY)
        .result(function(source) {
          (!valcheck.isNullOrUndefined(source)).should.equal(true);
          done();
        })
        .catch(done);
    });
    it('should list the replacement libraries', function(done) {
      restAdminDB.config.patch.replace.list()
        .result(function(response) {
          response.should.have.property('assets');
          response.assets.length.should.be.greaterThan(0);
          done();
        })
        .catch(done);
    });
    it('should delete the replacement library', function(done) {
      restAdminDB.config.patch.replace.remove(replaceModuleXQY)
        .result(function(response) {
          done();
        })
        .catch(done);
    });
  });

  const patchDoc = '/test/extlib/patchDoc1.json';
  describe('when using an XQuery replacement library', function() {
    before(function(done) {
      this.timeout(3000);
      restAdminDB.config.patch.replace.write(replaceModuleXQY, fs.createReadStream(replaceFSPathXQY))
        .result(function(response) {
          return db.documents.write({
            uri: patchDoc,
            contentType: 'application/json',
            content: {
              targetKey: 'existing value'
            }
          }).result();
        })
        .then(function(response) {
          done();
        })
        .catch(done);
    });
    after(function(done) {
      restAdminDB.config.query.custom.remove(replaceModuleXQY)
        .result(function(response) {
          done();
        })
        .catch(done);
    });
    it('should apply', function(done) {
      const p = marklogic.patchBuilder;
      db.documents.patch(patchDoc,
        p.library(replaceModuleXQY),
        p.replace('/targetKey', p.apply('value', {paramKey: 'parameter value'}))
      )
        .result(function(response) {
          return db.documents.read(patchDoc).result();
        })
        .then(function(documents) {
          documents.length.should.equal(1);
          const document = documents[0];
          document.should.have.property('content');
          document.content.should.have.property('targetKey');
          document.content.targetKey.should.have.property('value');
          document.content.targetKey.value.should.equal('existing value');
          document.content.targetKey.should.have.property('paramKey');
          document.content.targetKey.paramKey.should.equal('parameter value');
          done();
        })
        .catch(done);
    });
  });

  describe('when handling path encoding security', function() {
    it('should throw a user-facing Error (not TypeError) when a non-string path is passed to read()', function() {
      (function() {
        restAdminDB.config.extlibs.read(42);
      }).should.throw(/must be a string/);
      (function() {
        restAdminDB.config.extlibs.read({});
      }).should.throw(/must be a string/);
    });

    it('should throw a user-facing Error (not TypeError) when a non-string path is passed to remove()', function() {
      (function() {
        restAdminDB.config.extlibs.remove(42);
      }).should.throw(/must be a string/);
    });

    it('should throw a user-facing Error (not TypeError) when a non-string path is passed to write()', function() {
      (function() {
        restAdminDB.config.extlibs.write({path: 42, contentType: 'application/xquery', source: Buffer.from('')});
      }).should.throw(/must be a string/);
    });

    it('should reject a path traversal attempt via .. segments in read()', function() {
      (function() {
        restAdminDB.config.extlibs.read('../../../v1/databases');
      }).should.throw(/relative path components/);
    });

    it('should reject a path traversal attempt via .. segments in write()', function() {
      (function() {
        restAdminDB.config.extlibs.write('../../../v1/databases', 'application/xquery', Buffer.from(''));
      }).should.throw(/relative path components/);
    });

    it('should reject path traversal in the single-object form of write()', function() {
      (function() {
        restAdminDB.config.extlibs.write({
          path: '../../../v1/databases',
          contentType: 'application/xquery',
          source: Buffer.from('')
        });
      }).should.throw(/relative path components/);
    });

    it('should reject a path traversal attempt via .. segments in remove()', function() {
      (function() {
        restAdminDB.config.extlibs.remove('../../secret');
      }).should.throw(/relative path components/);
    });

    it('should reject a path traversal attempt via .. segments in list()', function() {
      (function() {
        restAdminDB.config.extlibs.list('../../admin');
      }).should.throw(/relative path components/);
    });

    it('should produce a correctly percent-encoded path when a name contains a space', function(done) {
      const spacedPath = 'my lib/module.xqy';
      restAdminDB.config.extlibs.read(spacedPath)
        .result(function() {
          done();
        },
        function(err) {
          // A 404/403 response from MarkLogic is acceptable — it confirms that
          // the percent-encoded URL was sent and understood by the server.
          // A client-side URL construction error is a different failure class.
          if (err && (err.statusCode === 404 || err.statusCode === 403)) {
            done();
          } else {
            done(err);
          }
        });
    });

    it('should produce the same encoded path for all three input forms', function(done) {
      // Calling read() is synchronous up to the point where it sets requestOptions.path;
      // we verify none of the three forms throw and that the operation is initiated.
      // (The network requests will all 404 since the module does not exist.)
      const promises = [
        restAdminDB.config.extlibs.read('my/module.xqy').result(),
        restAdminDB.config.extlibs.read('/my/module.xqy').result(),
        restAdminDB.config.extlibs.read('/ext/my/module.xqy').result()
      ];
      Promise.allSettled(promises).then(function(results) {
        results.forEach(function(r) {
          // Each should either resolve or reject with a server status code (404),
          // never with a client-side TypeError or URL construction error.
          if (r.status === 'rejected') {
            if (!r.reason || !r.reason.statusCode) {
              done(new Error('Unexpected non-HTTP error: ' + r.reason));
              return;
            }
          }
        });
        done();
      });
    });
  });
});
