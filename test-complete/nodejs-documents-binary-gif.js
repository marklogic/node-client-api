/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const fs     = require('fs');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');

const dbReader = marklogic.createDatabaseClient(testconfig.restReaderConnection);
const dbWriter = marklogic.createDatabaseClient(testconfig.restWriterConnection);

describe('Binary documents test', function() {
  const fsPath = __dirname + '/data/121-GIF-Image-GIF-gif_sample1.gif';
  const uri = '/test/binary/stream/121-GIF-Image-GIF-gif_sample1.gif';

  it('should write the binary with Readable stream', function(done) {
    this.timeout(10000);
    dbWriter.documents.write({
      uri: uri,
      contentType: 'image/gif',
      collections: ['imageColl'],
      content: fs.createReadStream(fsPath)
    }).
      result(function(response) {
        //console.log(response);
        response.documents[0].uri.should.equal(uri);
        done();
      }, done);
  });

  it('should read the binary with Readable stream', function(done) {
    this.timeout(10000);
    dbReader.documents.read(uri).
      result(function(documents) {
        documents[0].content.should.not.equal(null);
        //console.log(documents);
        done();
      }, done);
  });

  it('should remove the document', function(done) {
    this.timeout(10000);
    dbWriter.documents.remove(uri).
      result(function(response) {
        response.should.be.ok;
        done();
      }, done);
  });


});

