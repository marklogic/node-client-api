/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const testconfig = require('../etc/test-config-qa.js');
const fs = require('fs');

const marklogic = require('../');

const dbEval = marklogic.createDatabaseClient(testconfig.restEvaluatorConnection);
const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('Javascript invoke params negative test', function() {

  const fsPath = __dirname + '/data/sourceParamsNegative.js';
  const invokePath = '/ext/invokeTest/sourceParamsNegative.sjs';

  before(function(done) {
    this.timeout(10000);
    dbAdmin.config.extlibs.write({
      path: invokePath, contentType: 'application/javascript', source: fs.createReadStream(fsPath)
    }).
      result(function(response) {
        done();
      }, done);
  });

  after(function(done) {
    dbAdmin.config.extlibs.remove(invokePath).
      result(function(response) {
        done();
      }, done);
  });

  it('should fail to do javascript invoke with params', function(done) {
    dbEval.invoke(invokePath, {num1: 2, num2: 3}).result(function(values) {
      //console.log(values);
      //values[0].value.should.equal(5);
      values.should.equal('SHOULD HAVE FAILED');
      done();
    }, function(error) {
      //console.log(error);
      error.statusCode.should.equal(500);
      error.body.errorResponse.messageCode.should.equal('JS-JAVASCRIPT');
      done();
    });
  });

});
