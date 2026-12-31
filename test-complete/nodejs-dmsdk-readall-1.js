/*
 * Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
 */
const fs     = require('fs');
const path = require('path');

const marklogic = require('../');
const testconfig = require('../etc/test-config-qa.js');

const stream = require('stream');
const {expect} = require('chai');
const streamToArray = require('stream-to-array');

const resultUris = [];
const resulContents = [];
const selectFiles = [];
let uriStream = new stream.Readable();
const dbWriter = marklogic.createDatabaseClient(testconfig.dmsdkrestWriterConnection);

const inputJsonUris = [];
const inputContents = [];
function verifyArrays(arr1, arr2) {
  let isEqual = false;
  if (arr1.length !== arr2.length) {
    return false;
  }
  for (let i = 0; i < arr1.length; i++) {
    for (const e of arr2) {
      if (e === arr1[i]) {
        isEqual = true;
        break;
      }
    }
  }
  return isEqual;
}

function verifyCurrentContents(currResContent) {
  let isContentEqual = false;
  const currResValue = Object.values(currResContent).valueOf()[0];
  // For each object in resultsContents array
  for (let i = 0; i < inputContents.length; i++) {
    const c = inputContents[i];
    const cInputValue = Object.values(c).valueOf()[0];
    if (cInputValue === currResValue) {
      isContentEqual = true;
      break;
    }
  }
  return isContentEqual;
}

describe('readAll-tests-one', function() {
  before(function(done) {
    this.timeout(20000);
    //const selectFiles = [];
    const jsonDocreadable = new stream.Readable({objectMode: true});
    const multiDocreadable = new stream.Readable({objectMode: true});
    // Handle only .json, .xml and .txt files
    const allowedFiles = ['.json', '.xml', '.txt'];

    const dirPath = path.join(__dirname, '/data/dmsdk/writeall/');

    function includeFile(fName) {
      const fileExt = path.extname(fName);
      return allowedFiles.includes(fileExt);
    }

    const files = fs.readdirSync(dirPath).filter(includeFile);
    files.forEach(file => {
      const fileStat = fs.statSync(dirPath + '/' + file).isDirectory();
      if (!fileStat) {
        selectFiles.push(file);
      }
    });

    for (const file of selectFiles) {
      const fileTobeRead = dirPath + file;
      const data = fs.readFileSync(fileTobeRead, {encoding: 'utf8'});
      const findCType = path.extname(fileTobeRead);
      const jsonFN1 = {
        uri: file,
        contentType: findCType === '.json' ? 'application/json' : findCType === '.xml' ? 'application/xml' : 'application/text',
        collections: ['qatestsReadAll'],
        content: data
      };
      multiDocreadable.push(jsonFN1);
    }
    multiDocreadable.push(null);
    dbWriter.documents.writeAll(multiDocreadable, {
      onCompletion: ((summary) => {
        summary.docsWrittenSuccessfully.should.be.greaterThanOrEqual(6);
      })
    }); // End of pipe to writeAll - single byte

    for (let i = 0; i < 10; i++) {
      const tempJson = {
        uri: '/data/dmsdk/readAll-tests-one/' + i + '.json',
        contentType: 'application/json',
        content: {['key ' + i]: 'value ' + i}
      };
      jsonDocreadable.push(tempJson);
      // To validate / use later in tests.
      inputJsonUris.push(tempJson.uri);
      inputContents.push(tempJson.content);
    }
    jsonDocreadable.push(null);
    setTimeout(() => {}, 5000);
    dbWriter.documents.writeAll(jsonDocreadable, {
      onCompletion: ((summary) => {
        setTimeout(() => {}, 1000);
        summary.docsWrittenSuccessfully.should.be.greaterThanOrEqual(10);
      })
    }); // End of pipe to writeAll
    // Use uriStream as the input to readAll()
    uriStream = new stream.PassThrough({objectMode: true});
    inputJsonUris.forEach(uri => uriStream.push(uri));
    uriStream.push(null);
    setTimeout(() => {
      done();
    }, 5000);
  });

  after((function(done) {
    this.timeout(5000);
    dbWriter.documents.remove(inputJsonUris)
      .result(function(response) {
        done();
      })
      .catch(err => done(err))
      .catch(done);
  }));

  it('readAll multiple documents with batch options', function(done) {
    streamToArray(dbWriter.documents.readAll(uriStream, {
      inputkind: 'Array',
      batch: 5
    }),
    function(err, arr) {
      if (err) {
        done(err);
        return;
      }
      arr.forEach(item => {
        setTimeout(() => {}, 3000);
        resultUris.push(item.uri);
        resulContents.push(item.content);
      });
      setTimeout(() => {}, 3000);
      expect(verifyArrays(resultUris, inputJsonUris)).to.be.true;
      for (const c of resulContents) {
        expect(verifyCurrentContents(c)).to.be.true;
      }
      done();
    });
  });

  it('readAll one document with batch options', function(done) {
    uriStream = new stream.PassThrough({objectMode: true});
    uriStream.push('dmsdk.txt');
    uriStream.push(null);
    streamToArray(dbWriter.documents.readAll(uriStream, {
      inputkind: 'Array',
      batch: 5
    }),
    function(err, arr) {
      if (err) {
        done(err);
        return;
      }
      arr.forEach(item => {
        setTimeout(() => {}, 3000);
        expect(item.uri).to.equal('dmsdk.txt');
      });
      done();
    });
  });

  //Verify no errors when readAll has no Uris to read
  it('readAll no document Uris', function(done) {
    uriStream = new stream.PassThrough({objectMode: true});
    uriStream.push(null);
    const f = function noURIS() {
      dbWriter.documents.readAll(uriStream, {
        inputkind: 'Array',
        batch: 5
      });
    };
    expect(f).to.not.throw();
    done();
  });
}); // End of readAll tests
