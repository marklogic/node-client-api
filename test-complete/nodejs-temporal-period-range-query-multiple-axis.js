/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');

testconfig.manageAdminConnection.user     = 'admin';
testconfig.manageAdminConnection.password = 'admin';
const db = marklogic.createDatabaseClient(testconfig.restWriterConnection);
const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);
const q = marklogic.queryBuilder;

describe('Temporal period range query multiple axis test', function() {

  const docuri = 'temporalDoc.json';

  before(function(done) {
    db.documents.write({
      uri: docuri,
      collections: ['coll0', 'coll1'],
      temporalCollection: 'temporalCollection',
      contentType: 'application/json',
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

  it('should update the document content', function(done) {
    db.documents.write({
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
    }, done);
  });

  it('should do period range query using aln_contains', function(done) {
    db.documents.query(q.where(
      q.periodRange(['validTime', 'validTime'], 'aln_contains', [
        q.period('2003-01-01T00:00:01', '2008-12-31T23:59:58')]),
      q.collection('temporalCollection')
    )).result(function(response) {
      response.length.should.equal(2);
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
      }, done);
  });

});
