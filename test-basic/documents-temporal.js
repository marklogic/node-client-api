/*
* Copyright (c) 2015-2025 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');


const valcheck = require('core-util-is');

const testconfig = require('../etc/test-config.js');

const marklogic = require('../');
const q = marklogic.queryBuilder;

const db = marklogic.createDatabaseClient(testconfig.restTemporalConnection);
const restAdminDB = marklogic.createDatabaseClient(testconfig.restAdminConnection);

/* ASSUMPTION: this test will not be run more frequently
 * than once every 10 seconds. To run more frequently,
 * adjust the temporal intervals accordingly.
 */
describe('temporal document', function() {
  const uri1 = '/test/temporal/doc1.json';
  const uri2 = '/test/temporal/doc2.json';

  const rangeStart = new Date();
  const baseSeconds = getBaseSeconds(rangeStart);
  rangeStart.setSeconds(baseSeconds);

  const validStart = new Date(rangeStart.getTime());
  validStart.setSeconds(baseSeconds + 1);

  const validEnd = new Date(rangeStart.getTime());
  validEnd.setSeconds(baseSeconds + 5);

  const rangeEnd = new Date(rangeStart.getTime());
  rangeEnd.setSeconds(baseSeconds + 6);

  it('should write and read temporal documents', function(done) {
    db.documents.write({
      temporalCollection: 'temporalCollection',
      documents: [{
        uri: uri1,
        contentType: 'application/json',
        content: {
          property1: 'belief 1',
          systemStartTime: '1111-11-11T11:11:11Z',
          systemEndTime: '9999-12-31T23:59:59Z',
          validStartTime: validStart,
          validEndTime: validEnd
        }
      }, {
        uri: uri2,
        contentType: 'application/json',
        content: {
          property1: 'belief 2',
          systemStartTime: '1111-11-11T11:11:11Z',
          systemEndTime: '9999-12-31T23:59:59Z',
          validStartTime: validStart,
          validEndTime: validEnd
        }
      }]})
      .result(function(response) {
        const documents = response.documents;
        documents.should.have.property('length');
        documents.length.should.equal(2);
        response.should.have.property('systemTime');
        const uris = documents.map(function(document) {
          return document.uri;
        });
        return db.documents.read(uris).result();
      })
      .then(function(documents) {
        documents.should.have.property('length');
        documents.length.should.equal(2);
        const latestNow = Date.now();
        for (let i = 0; i < 2; i++) {
          const document = documents[i];
          document.should.have.property('content');
          document.content.should.have.property('systemStartTime');
          const documentStart = new Date(document.content.systemStartTime).getTime();
          latestNow.should.be.greaterThan(documentStart);
        }
        done();
      })
      .catch(done);
  });
  it('should advance the LSQT', function(done) {
    restAdminDB.documents.advanceLsqt('temporalCollection', 60)
      .result(function(response) {
        response.should.have.property('lsqt');
        const parsed = Date.parse(response.lsqt);
        valcheck.isNumber(parsed).should.equal(true);
        done();
      })
      .catch(done);
  });
  /* TODO: requires a REST interface to temporal:advance-lsqt() to create the collection LSQT document
  it('should query temporal documents relative to lsqt', function(done) {
    db.documents.query(q.where(
        q.lsqtQuery('temporalCollection')
      ))
    .result(function(documents) {
      documents.should.have.property('length');
      documents.length.should.equal(2);
      var checked = documents.filter(function(document){
        return document.uri === uri1 || document.uri === uri2;
        });
      checked.should.have.property('length');
      checked.length.should.equal(2);
      done();
      })
    .catch(done);
  });
 */
  it('should query a range of temporal documents', function(done) {
    db.documents.query(q.where(
      q.periodRange('validTime', 'aln_contained_by', q.period(rangeStart, rangeEnd))
    ))
      .result(function(documents) {
        documents.should.have.property('length');
        documents.length.should.equal(2);
        const checked = documents.filter(function(document) {
          return document.uri === uri1 || document.uri === uri2;
        });
        checked.should.have.property('length');
        checked.length.should.equal(2);
        done();
      })
      .catch(done);
  });
  it('should remove temporal documents', function(done) {
    const delUri1 = '/test/temporal/deletableDoc1.json';
    db.documents.write({
      temporalCollection: 'temporalCollection',
      documents: [{
        uri: delUri1,
        contentType: 'application/json',
        content: {
          property1: 'deletable belief',
          systemStartTime: '1111-11-11T11:11:11Z',
          systemEndTime: '9999-12-31T23:59:59Z',
          validStartTime: validStart,
          validEndTime: validEnd
        }
      }]})
      .result(function(response) {
        response.should.have.property('systemTime');
        return db.documents.remove({
          temporalCollection: 'temporalCollection',
          uris: delUri1
        }).result();
      })
      .then(function(response) {
        response.should.have.property('systemTime');
        return db.documents.query(q.where(
          q.document(delUri1),
          q.periodRange('validTime', 'aln_contained_by', q.period(rangeStart, rangeEnd))
        )).result();
      })
      .then(function(documents) {
        documents.should.have.property('length');
        documents.length.should.equal(1);
        const latestNow = Date.now();
        const document = documents[0];
        document.should.have.property('content');
        document.content.should.have.property('systemEndTime');
        const documentEnd = new Date(document.content.systemEndTime).getTime();
        latestNow.should.be.greaterThan(documentEnd);
        done();
      })
      .catch(done);
  });
});

function getBaseSeconds(date) {
  let seconds = date.getSeconds();

  let floor = 0;
  while (floor < 50) {
    const ceiling = floor + 10;
    if (seconds < ceiling) {
      break;
    }
    floor = ceiling;
  }
  seconds = floor;

  return seconds;
}
