/*
* Copyright (c) 2015-2025 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');
const fs = require('fs');
const concatStream = require('concat-stream');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');

const db = marklogic.createDatabaseClient(testconfig.restReaderConnection);
const dbWriter = marklogic.createDatabaseClient(testconfig.restWriterConnection);
const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('Transform test with combination', function() {
  /*before(function(done){
    this.timeout(10000);
    dbWriter.documents.write({
      uri: '/test/transform/comboTransform.json',
      contentType: 'application/json',
      content: {title: 'combo'}
    }).
    result(function(response){done();}, done);
  });*/

  const transformName1 = 'flagParam';
  const transformPath1 = __dirname + '/data/flagTransform.xqy';
  const transformName2 = 'timestamp';
  const transformPath2 = __dirname + '/data/timestampTransform.js';

  it('should write the transform', function(done) {
    this.timeout(10000);
    fs.createReadStream(transformPath1).
      pipe(concatStream({encoding: 'string'}, function(source) {
        dbAdmin.config.transforms.write(transformName1, 'xquery', source).
          result(function(response) {
            done();
          }, done);
      }));
  });

  it('should write the transform', function(done) {
    this.timeout(10000);
    fs.createReadStream(transformPath2).
      pipe(concatStream({encoding: 'string'}, function(source) {
        dbAdmin.config.transforms.write(transformName2, 'javascript', source).
          result(function(response) {
            done();
          }, done);
      }));
  });


  it('should modify during write and read', function(done) {
    this.timeout(10000);
    dbWriter.documents.write({
      uri: '/test/transform/comboTransform.json',
      contentType: 'application/json',
      content: {title: 'combo transform'},
      transform: [transformName1, {flag: 'mountain'}]
    }).
      result(function(response) {
        db.documents.read({uris: '/test/transform/comboTransform.json', transform: transformName2}).
          result(function(documents) {
            //console.log(JSON.stringify(documents, null, 4));
            documents[0].content.flagParam.should.equal('mountain');
            documents[0].content.should.have.property('timestamp');
            done();
          }, done);
      }, done);
  });

  it('should remove the documents', function(done) {
    dbAdmin.documents.removeAll({
      directory: '/test/transform/'
    }).
      result(function(response) {
        response.should.be.ok;
        done();
      }, done);
  });

});
