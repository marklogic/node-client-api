/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const testconfig = require('../etc/test-config-qa.js');
const fs = require('fs');

const marklogic = require('../');

const dbEval = marklogic.createDatabaseClient(testconfig.restEvaluatorConnection);
const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('Xquery invoke simple negative test', function() {

  const fsPath = __dirname + '/data/sourceSimpleNegative.xqy';
  const invokePath = '/ext/invokeTest/sourceSimpleNegative.xqy';

  before(function(done) {
    this.timeout(10000);
    dbAdmin.config.extlibs.write({
      path: invokePath, contentType: 'application/xquery', source: fs.createReadStream(fsPath)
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

  it('should do simple xquery invoke', function(done) {
    dbEval.invoke(invokePath).result(function(values) {
      //console.log(values);
      values.should.equal('SHOULD HAVE FAILED');
      done();
    }, function(error) {
      //console.log(error);
      error.statusCode.should.equal(500);
      error.body.errorResponse.messageCode.should.equal('XDMP-UNDVAR');
      done();
    });
  });

});
