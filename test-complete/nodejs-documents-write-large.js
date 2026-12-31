/*
* Copyright (c) 2015-2025 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const fs     = require('fs');
const stream = require('stream');
const util   = require('util');

const concatStream = require('concat-stream');
const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');

const dbReader = marklogic.createDatabaseClient(testconfig.restReaderConnection);
const dbWriter = marklogic.createDatabaseClient(testconfig.restWriterConnection);
const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('Large document write test', function() {
  const binaryPath = __dirname + '/data/shaks200all.xml';
  let binaryValue = null;
  before(function(done) {
    this.timeout(10000);
    fs.createReadStream(binaryPath).
      pipe(concatStream({encoding: 'buffer'}, function(value) {
        binaryValue = value;
        done();
      }));
  });

  it('should write the large document with Readable stream', function(done) {
    this.timeout(30000);
    const uri = '/test/write/shaks200all.xml';
    const readableBinary = new ValueStream(binaryValue);
    //readableBinary.pause();
    dbWriter.documents.write({
      uri: uri,
      contentType: 'application/xml',
      quality: 25,
      properties: {prop1: 'large file'},
      content: readableBinary
    }).
      result(function(response) {
        response.should.have.property('documents');
        done();
      }, done);
  });

  /*it('should read the large document with Readable stream', function(done){
    this.timeout(30000);
    var uri = '/test/write/shaks200all.xml';
    dbReader.documents.read(uri).
    result(function(documents){
      var count = (JSON.stringify(documents).match(/TITLE/g) || []).length;
      //console.log(count);
      count.should.equal(2064);
      //console.log(JSON.stringify(documents, null, 2));
      done();
    }, done);
  });*/

  it('should read the large document with Readable stream', function(done) {
    this.timeout(30000);
    const uri = '/test/write/shaks200all.xml';
    let chunks = 0;
    let length = 0;
    dbReader.documents.read(uri).stream('chunked').
      on('data', function(chunk) {
        //console.log(chunk);
        //console.log(chunk.length);
        chunks++;
        length += chunk.length;
      }).
      on('end', function() {
        //console.log('read '+ chunks + ' chunks of ' + length + ' length');
        chunks.should.be.greaterThan(1);
        length.should.equal(7648280);
        done();
      }, done);
  });

  it('should read the large document metadata', function(done) {
    this.timeout(10000);
    const uri = '/test/write/shaks200all.xml';
    dbReader.documents.read({uris: uri, categories: ['metadata']})
      .result(function(documents) {
        const document = documents[0];
        document.quality.should.equal(25);
        document.properties.prop1.should.equal('large file');
        done();
      }, done);
  });

  it('should delete the xml file file', function(done) {
    dbAdmin.documents.removeAll({
      all: true
    }).
      result(function(response) {
        done();
      }, done);
  });

});

function ValueStream(value) {
  stream.Readable.call(this);
  this.value    = value;
}
util.inherits(ValueStream, stream.Readable);
ValueStream.prototype._read = function() {
  this.push(this.value);
  this.push(null);
};
