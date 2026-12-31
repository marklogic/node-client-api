/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/

process.env.NODE_ENV = 'development';

const should = require('should');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');

const db = marklogic.createDatabaseClient(testconfig.restWriterConnection);

describe('Process Env Test', function() {

  before(function(done) {
    this.timeout(10000);
    db.documents.write({
      uri: '/process/env/test.json',
      content: {name: 'development'}
    }).result(function(response) {
      done();
    }, done);
  });

  const selectOneDocument = function() {
    const uri = '/some/uri/test.json'; //replace with VALID URI
    return db.documents.read(uri).result();
  };
  const resolve = function(document) {
    //console.log(document);
    document.should.be.empty;
  };
  const reject = function(error) {
    console.log(error);
  };
  selectOneDocument().then(resolve, reject);

  it('should delete the document', function(done) {
    db.documents.remove('/process/env/test.json').result(function(document) {
      document.removed.should.eql(true);
      done();
    }, done);
  });

  process.env.NODE_ENV = undefined;

});
