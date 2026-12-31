/*
* Copyright (c) 2015-2025 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');

testconfig.manageAdminConnection.user     = 'admin';
testconfig.manageAdminConnection.password = 'admin';

const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);
const dbWriter = marklogic.createDatabaseClient(testconfig.restWriterConnection);
const p = marklogic.patchBuilder;

describe('Temporal patch test', function() {

  const docuri = 'temporalDoc.json';

  before(function(done) {
    this.timeout(10000);
    dbWriter.documents.write({
      uri: docuri,
      collections: ['coll0', 'coll1'],
      temporalCollection: 'temporalCollection',
      contentType: 'application/json',
      quality: 10,
      permissions: [
        {'role-name': 'app-user', capabilities: ['read']},
        {'role-name': 'app-builder', capabilities: ['read', 'update', 'execute']}
      ],
      properties: {prop1: 'foo updated', prop2: 50},
      content: {
        'System': {
          'systemStartTime': '',
          'systemEndTime': '',
        },
        'Valid': {
          'validStartTime': '2003-01-01T00:00:00',
          'validEndTime': '2008-12-31T23:59:59'
        },
        'Address': '888 Skyway Park',
        'uri': 'javaSingleDoc1.json',
        id: 12,
        name: 'Jason'
      }
    }).result(function(response) {
      done();
    })
      .catch(done);
  });

  // Cannot set collections on a temporal document
  it('should not apply the patch with collections', function(done) {
    dbWriter.documents.patch({
      uri: docuri,
      categories: ['metadata'],
      operations: [
        p.insert('array-node("collections")', 'last-child', 'addedCollection')
        // p.replace('quality', 24)
      ]
    }).result(function(response) {
      ////console.log(JSON.stringify(response, null, 4));
      response.uri.should.equal(docuri);
      done();
    }, function(err) {
      err.statusCode.should.equal(400);  // Bad request
      done();
    },
    done);
  });

  // Cannot set quality on a temporal document
  it('should not apply the patch with quality', function(done) {
    dbWriter.documents.patch({
      uri: docuri,
      categories: ['metadata'],
      operations: [
        p.replace('quality', 24)
      ]
    }).result(function(response) {
      response.uri.should.equal(docuri);
      done();
    }, function(err) {
      err.statusCode.should.equal(400);  // Bad request
      done();
    },
    done);
  });

  // Cannot patch content on a temporal document
  it('should not apply the patch with content', function(done) {
    dbWriter.documents.patch(docuri,
      p.pathLanguage('jsonpath'),
      p.replace('$.name', 'Bourne')
    ).result(function(response) {
      ////console.log(JSON.stringify(response, null, 4));
      response.uri.should.equal(docuri);
      done();
    }, function(err) {
      err.statusCode.should.equal(400);  // Bad request
      done();
    },
    done);
  });

  // Properties of a temporal document can be set
  it('should apply the patch with properties', function(done) {
    dbWriter.documents.patch({
      uri: docuri,
      categories: ['metadata'],
      operations: [
        p.insert('properties', 'last-child', {'newPropKey': 'Newly Inserted Property'})
        // p.replace('quality', 24)
      ]
    }).result(function(response) {
      ////console.log(JSON.stringify(response, null, 4));
      response.uri.should.equal(docuri);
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
