/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');
const fs = require('fs');
const concatStream = require('concat-stream');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');

const db = marklogic.createDatabaseClient(testconfig.restReaderConnection);
const dbWriter = marklogic.createDatabaseClient(testconfig.restWriterConnection);
const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('Transform with params', function() {
  before(function(done) {
    this.timeout(10000);
    dbWriter.documents.write({
      uri: '/test/transform/paramTransform1.json',
      contentType: 'application/json',
      quality: 10,
      content: {title: 'hello world'}
    },
    {
      uri: '/test/transform/paramTransform2.json',
      contentType: 'application/json',
      quality: 15,
      content: {title: 'here you go'}
    }).
      result(function(response) {
        done();
      }, done);
  });

  const transformName = 'paramTransform';
  const transformPath = __dirname + '/data/paramTransform.js';

  it('should write the transform', function(done) {
    this.timeout(10000);
    fs.createReadStream(transformPath).
      pipe(concatStream({encoding: 'string'}, function(source) {
        dbAdmin.config.transforms.write(transformName, 'javascript', source).
          result(function(response) {
            done();
          }, done);
      }));
  });

  const uri1 = '/test/transform/paramTransform1.json';
  const uri2 = '/test/transform/paramTransform2.json';

  it('should return transformed content and metadata during read', function(done) {
    db.documents.read({
      uris: [uri1, uri2],
      categories: ['content', 'metadata'],
      transform: [transformName,
        {title: 'new title', myInt: 2, myBool: true}
      ]
    }).
      result(function(response) {
        //console.log(JSON.stringify(response, null, 2));
        response[0].content.title.should.equal('new title');
        response[0].content.intKey.should.equal(2);
        response[0].content.boolKey.should.equal(true);
        done();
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

  it('should remove the transform', function(done) {
    dbAdmin.config.transforms.remove(transformName).
      result(function(response) {
        response.should.be.ok;
        done();
      }, done);
  });

});
