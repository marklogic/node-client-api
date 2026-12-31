/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const fs = require('fs');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');

const db = marklogic.createDatabaseClient(testconfig.restWriterConnection);
const restAdminDB = marklogic.createDatabaseClient(testconfig.restAdminConnection);
const serviceName = 'issue-257';
const servicePath = __dirname + '/data/issue-257.sjs';

describe('Issue 257', function() {

  before('should write the extension service', function(done) {
    restAdminDB.config.resources.write(serviceName, 'javascript', fs.createReadStream(servicePath)).
      result(function(response) {
        done();
      }, done);
  });

  it('should post without document property', function(done) {
    db.resources.post({
      name: serviceName
    }).result(function(response) {
      //console.log(JSON.stringify(response, null, 2));
      response.should.equal('POST worked');
      done();
    }, done);
  });

  after('should delete the extension service', function(done) {
    restAdminDB.config.resources.remove(serviceName).
      result(function(response) {
        done();
      }, done);
  });

});
