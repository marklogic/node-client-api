/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const fs     = require('fs');
const readline = require('readline');
const path = require('path');

const marklogic = require('../');
const q = marklogic.queryBuilder;
const ctsqb = marklogic.ctsQueryBuilder;

const testconfig = require('../etc/test-config-qa.js');

const stream = require('stream');
const {expect} = require('chai');

const dbWriter = marklogic.createDatabaseClient(testconfig.dmsdkrestWriterConnection);
describe('queryAll-tests-1', function() {
  before(function(done) {
    this.timeout(10000);
    const selectFiles = [];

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
        collections: ['qatestsReadText'],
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
    setTimeout(() => {
      done();
    }, 1000);
  });

  after(function(done) {
    this.timeout(10000);
    const fileName1 = path.join(__dirname, '/data/dmsdk/queryAllColl.txt');
    const fileName2 = path.join(__dirname, '/data/dmsdk/queryAllOneResult.txt');
    try {
      fs.unlink(fileName1, function(err) {});
      fs.unlink(fileName2, function(err) {});
    } catch {}
    done();
  });

  it('queryAll in collection', function(done) {
    this.timeout(10000);
    const fileNamequeryAllColl = path.join(__dirname, '/data/dmsdk/queryAllColl.txt');
    const query = q.where(ctsqb.cts.collectionQuery('qatestsReadText'));
    const resqueryAllCollFile = fs.createWriteStream(fileNamequeryAllColl, {flag: 'a'});
    try {
      dbWriter.documents.queryAll(query, {
        consistentSnapshot: false,
        onCompletion: ((summary) => {
          const soFar =  summary.urisReadSoFar;
          const failedToRead = summary.urisFailedToBeRead;
          const snapshot = summary.consistentSnapshotTimestamp;

          resqueryAllCollFile.write('soFar : ');
          resqueryAllCollFile.write(soFar.toString());
          resqueryAllCollFile.write('\n');

          resqueryAllCollFile.write('failedToRead : ');
          resqueryAllCollFile.write(failedToRead.toString());
          resqueryAllCollFile.write('\n');

          resqueryAllCollFile.write('snapshot : ');
          resqueryAllCollFile.write(snapshot.toString());
          resqueryAllCollFile.write('\n');

          resqueryAllCollFile.end();
        })
      });
      done();
    } catch (err) {
      done(err);
    }
  });

  it('verify queryAll summary report in collection', function(done) {
    this.timeout(10000);
    const arr = new Array('soFar : 5', 'failedToRead : 0', 'snapshot : ');
    let lnCnt = 0;
    const fileName = path.join(__dirname, '/data/dmsdk/queryAllColl.txt');

    verifyqueryAllCollFileContent(fileName);
    done();
    async function verifyqueryAllCollFileContent(fileName) {
      const fileStream = fs.createReadStream(fileName);

      const rl = readline.createInterface({
        input: fileStream,
        crlfDelay: Infinity
      });
      for await (const line of rl) {
        // Each line in input txt will be successively available here as `line`.
        expect(line).to.equal(arr[lnCnt]);
        lnCnt++;
      }
    }
  });

  it('queryAll with one result', function(done) {
    this.timeout(10000);
    const query = q.where(ctsqb.cts.wordQuery('Vannevar'));
    const fileName = path.join(__dirname, '/data/dmsdk/queryAllOneResult.txt');
    const resqueryAllCollFile = fs.createWriteStream(fileName, {flag: 'a'});
    //resqueryAllCollFile
    try {
      dbWriter.documents.queryAll(query, {
        consistentSnapshot: false,
        batchSize: 1,
        onCompletion: ((summary) => {
        })
      }).pipe(resqueryAllCollFile);

      done();
    } catch (err) {
      done(err);
    }
  });

  it('verify queryAll one output', function(done) {
    this.timeout(10000);
    const arr = new Array('constraint1.json');
    let lnCnt = 0;
    const fileName = path.join(__dirname, '/data/dmsdk/queryAllOneResult.txt');

    verifyqueryAllOneFileContent(fileName);
    done();
    async function verifyqueryAllOneFileContent(fileName) {
      const fileStream = fs.createReadStream(fileName);

      const rl = readline.createInterface({
        input: fileStream,
        crlfDelay: Infinity
      });
      for await (const line of rl) {
        // Each line in input txt will be successively available here as `line`.
        expect(line).to.equal(arr[lnCnt]);
        lnCnt++;
      }
    }
  });

}); // End of queryAll tests 1

describe('queryAll-tests-2', function() {
  before(function(done) {
    this.timeout(10000);
    const selectFiles = [];

    const multiDocreadable = new stream.Readable({objectMode: true});
    // Handle only .json, .xml and .txt files
    const allowedFiles = ['.json', '.xml', '.txt'];

    const dirPath = path.join(__dirname, '/data/dmsdk/queryall/');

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
        collections: ['multibyte'],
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
    setTimeout(() => {
      done();
    }, 1000);
  });

  after(function(done) {
    this.timeout(10000);
    const fileNameMB = path.join(__dirname, '/data/dmsdk/queryAllMBResult.txt');
    try {
      fs.unlinkSync(fileNameMB);
    } catch {}
    done();
  });

  it('Multibyte queryAll with one result', function(done) {
    this.timeout(10000);
    try {
      const query = q.where(ctsqb.cts.collectionQuery('multibyte'));
      const fileName = path.join(__dirname, '/data/dmsdk/queryAllMBResult.txt');

      const resFile = fs.createWriteStream(fileName, {flag: 'a'});

      dbWriter.documents.queryAll(query, {
        consistentSnapshot: false,
        batchSize: 1,
        onCompletion: ((summary) => {
        })
      }).pipe(resFile);
      setTimeout(() => {
        done();
      }, 5000);
    } catch (err) {
      done(err);
    }
  });

  it('verify queryAll output report for one doc', function(done) {
    this.timeout(10000);
    const fileName = path.join(__dirname, '/data/dmsdk/queryAllMBResult.txt');
    const data = fs.readFileSync(fileName, {encoding: 'utf8', flag: 'r'});
    const uriName = data.replace(/\s/g, '');
    expect(uriName).to.equal('multibyte1.xml');
    done();
  });
}); // End of queryAll tests 2
