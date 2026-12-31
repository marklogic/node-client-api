/*
* Copyright (c) 2015-2025 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');

const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('Server props test', function() {

  it('should read server props', function(done) {
    dbAdmin.config.serverprops.read().result(function(values) {
      //console.log(values);
      values.debug.should.equal(false);
      done();
    }, done);
  });

  it('should write server props', function(done) {
    dbAdmin.config.serverprops.write({debug: true}).
      result(function(values) {
        done();
      }, done);
  });

  it('should read server props after changing it', function(done) {
    dbAdmin.config.serverprops.read().result(function(values) {
      //console.log(values);
      values.debug.should.equal(true);
      done();
    }, done);
  });

  it('should change back the server props', function(done) {
    dbAdmin.config.serverprops.write({debug: false}).
      result(function(values) {
        done();
      }, done);
  });

});
