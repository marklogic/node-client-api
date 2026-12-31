/*
* Copyright (c) 2015-2025 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const testconfig = require('../etc/test-config-qa.js');
const fs = require('fs');

const marklogic = require('../');

const dbEval = marklogic.createDatabaseClient(testconfig.restEvaluatorConnection);
const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('Xquery invoke test', function() {

  const fsPath = __dirname + '/data/sourceSimple.xqy';
  const invokePath = '/ext/invokeTest/sourceSimple.xqy';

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
      values[0].value.should.equal('hello world');
      done();
    }, done);
  });

});
