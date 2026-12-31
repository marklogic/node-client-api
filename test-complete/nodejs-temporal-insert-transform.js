/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');

const concatStream = require('concat-stream');
const fs = require('fs');

testconfig.manageAdminConnection.user     = 'admin';
testconfig.manageAdminConnection.password = 'admin';

const db = marklogic.createDatabaseClient(testconfig.restWriterConnection);
const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('Temporal insert transform test', function() {

  const docuri = 'temporalDoc.json';
  const docuri2 = 'nonTemporalDoc.json';

  const transformName1 = 'flagParam';
  const transformPath1 = __dirname + '/data/flagTransform.xqy';

  const transformName2 = 'timestamp';
  const transformPath2 = __dirname + '/data/timestampTransform.js';

  before(function(done) {
    this.timeout(10000);
    fs.createReadStream(transformPath1).
      pipe(concatStream({encoding: 'string'}, function(source) {
        dbAdmin.config.transforms.write(transformName1, 'xquery', source).
          result(function(response) {
            done();
          })
          .catch(done);
      }));
  });

  before(function(done) {
    fs.createReadStream(transformPath2).
      pipe(concatStream({encoding: 'string'}, function(source) {
        dbAdmin.config.transforms.write(transformName2, 'javascript', source).
          result(function(response) {
            done();
          }, done);
      }));
  });

  before(function(done) {
    db.documents.write({
      uri: docuri,
      collections: ['coll0', 'coll1'],
      temporalCollection: 'temporalCollection',
      contentType: 'application/json',
      transform: [transformName1, {flag: 'sunshine'}],
      quality: 10,
      permissions: [
        {'role-name': 'app-user', capabilities: ['read']},
        {'role-name': 'app-builder', capabilities: ['read', 'update']}
      ],
      properties: {prop1: 'foo', prop2: 25},
      content: {
        'System': {
          'systemStartTime': '',
          'systemEndTime': '',
        },
        'Valid': {
          'validStartTime': '2001-01-01T00:00:00',
          'validEndTime': '2011-12-31T23:59:59'
        },
        'Address': '999 Skyway Park',
        'uri': 'javaSingleDoc1.json',
        id: 12,
        name: 'Jason'
      }
    }
    ).result(function(response) {
      done();
    }, done);
  });

  before(function(done) {
    db.documents.write({
      uri: docuri2,
      collections: ['coll0', 'coll1'],
      temporalCollection: 'temporalCollection',
      contentType: 'application/json',
      transform: transformName2,
      quality: 10,
      permissions: [
        {'role-name': 'app-user', capabilities: ['read']},
        {'role-name': 'app-builder', capabilities: ['read', 'update']}
      ],
      properties: {prop1: 'bar', prop2: 50},
      content: {
        'System': {
          'systemStartTime': '',
          'systemEndTime': '',
        },
        'Valid': {
          'validStartTime': '2001-01-01T00:00:00',
          'validEndTime': '2011-12-31T23:59:59'
        },
        'Address': '888 Skyway Park',
        'uri': 'javaSingleDoc2.json',
        id: 12,
        name: 'Bourne'
      }
    }
    ).result(function(response) {
      done();
    }, done);
  });

  it('should read the document content name', function(done) {
    db.documents.read({uris: docuri}).result(function(documents) {
      const document = documents[0];
      document.content.content.Address.should.equal('999 Skyway Park');
      done();
    }, done);
  });

  it('should read the document valid dates', function(done) {
    db.documents.read({uris: docuri, categories: ['content']}).result(function(documents) {
      const document = documents[0];
      document.content.content.Valid.validStartTime.should.equal('2001-01-01T00:00:00');
      document.content.content.Valid.validEndTime.should.equal('2011-12-31T23:59:59');
      done();
    }, done);
  });

  it('should read the document quality (metadata) and content', function(done) {
    db.documents.read({uris: docuri, categories: ['metadata', 'content']})
      .result(function(documents) {
        const document = documents[0];
        document.quality.should.equal(10);
        document.properties.prop1.should.equal('foo');
        done();
      }, done);
  });

  it('should read the document collections', function(done) {
    db.documents.read({uris: docuri, categories: ['metadata']}).result(function(documents) {
      const document = documents[0];
      const collCount = document.collections.length;
      collCount.should.equal(5);  // Should be coll0, coll1, temporalCollection, docUri and latest
      for (let i = 0; i < collCount; i++) {

        if (document.collections[i] !== 'temporalCollection' && document.collections[i] !== 'coll0' &&
            document.collections[i] !== 'coll1' && document.collections[i] !== 'latest' &&
            document.collections[i] !== docuri) {
          //console.log("Invalid Collection: " + coll);
          should.equal(false, true);
        }
      }
      done();
    }, done);
  });

  it('should read the document permissions', function(done) {
    db.documents.read({uris: docuri, categories: ['metadata']}).result(function(documents) {
      const document = documents[0];
      let permissionsCount = 0;
      document.permissions.forEach(function(permission) {
        switch (permission['role-name']) {
        case 'app-user':
          permissionsCount++;
          permission.capabilities.length.should.equal(1);
          permission.capabilities[0].should.equal('read');
          break;
        case 'app-builder':
          permissionsCount++;
          permission.capabilities.length.should.equal(2);
          permission.capabilities.should.containEql('read');
          permission.capabilities.should.containEql('update');
          break;
        }
      });
      permissionsCount.should.equal(2);
      done();
    }, done);
  });

  it('should read multiple documents', function(done) {
    db.documents.read({uris: [docuri], categories: ['content']}).result(function(documents) {
      documents[0].content.content.id.should.equal(12);
      done();
    }, done);
  });

  it('should read multiple documents with an invalid one', function(done) {
    db.documents.read({uris: [docuri, '/not/here/blah.json'], categories: ['content']}).result(function(documents) {
      documents[0].content.content.id.should.equal(12);
      done();
    }, done);
  });

  it('should read properties added by transform', function(done) {
    db.documents.read({uris: [docuri], categories: ['content']}).result(function(documents) {
      documents[0].content.flagParam.should.equal('sunshine');
      done();
    }, done);
  });

  it('should remove the transform1', function(done) {
    dbAdmin.config.transforms.remove(transformName1).
      result(function(response) {
        response.should.be.ok;
        done();
      }, done);
  });

  it('should remove the transform2', function(done) {
    dbAdmin.config.transforms.remove(transformName2).
      result(function(response) {
        response.should.be.ok;
        done();
      }, done);
  });

  /*after(function(done) {
   return adminManager.post({
      endpoint: '/manage/v2/databases/' + testconfig.testServerName,
      contentType: 'application/json',
      accept: 'application/json',
      body:   {'operation': 'clear-database'}
    }).result().then(function(response) {
      if (response >= 400) {
        console.log(response);
      }
      done();
    }, function(err) {
      console.log(err); done();
    },
    done);
  });*/

  after(function(done) {
    dbAdmin.documents.removeAll({
      all: true
    }).
      result(function(response) {
        done();
      })
      .catch(done);
  });

});
