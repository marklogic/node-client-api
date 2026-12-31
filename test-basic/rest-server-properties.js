/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const testconfig = require('../etc/test-config.js');

const valcheck = require('core-util-is');
const marklogic = require('../');

const db = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('rest server properties', function() {
  it('should read and write properties', function(done) {
    const propKey = 'validate-queries';
    let origVal = null;
    db.config.serverprops.read()
      .result(function(props) {
        valcheck.isNullOrUndefined(props).should.equal(false);
        origVal = props[propKey];
        valcheck.isNullOrUndefined(origVal).should.equal(false);
        props[propKey] = !origVal;
        return db.config.serverprops.write(props).result();
      })
      .then(function(response) {
        response.should.equal(true);
        return db.config.serverprops.read().result();
      })
      .then(function(props) {
        valcheck.isNullOrUndefined(props).should.equal(false);
        const modVal = props[propKey];
        valcheck.isNullOrUndefined(modVal).should.equal(false);
        modVal.should.equal(!origVal);
        const sparseProps = {};
        sparseProps[propKey] = origVal;
        return db.config.serverprops.write(sparseProps).result();
      })
      .then(function(response) {
        return db.config.serverprops.read().result();
      })
      .then(function(props) {
        valcheck.isNullOrUndefined(props).should.equal(false);
        const revertVal = props[propKey];
        valcheck.isNullOrUndefined(revertVal).should.equal(false);
        revertVal.should.equal(origVal);
        done();
      })
      .catch(done);
  });
});
