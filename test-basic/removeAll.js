/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const testconfig = require('../etc/test-config.js');

const marklogic = require('../');

const db = marklogic.createDatabaseClient(testconfig.restWriterConnection);

// NOTE: clears the forest
describe('document remove all', function() {
  before(function(done) {
    const types = ['collection', 'directory', 'all'];
    const max = 2;
    const docs = [];
    types.forEach(function(type) {
      const collection = '/removeAll/' + type;
      for (let i = 0; i < max; i++) {
        docs.push({
          uri: collection + '/doc' + i + '.txt',
          collections: [collection],
          contentType: 'text/plain',
          content: type + ' text ' + i
        });
      }
    });
    db.documents.write(docs)
      .result(function(response) {
        done();
      })
      .catch(done);
  });
  it('should remove the collection', function(done) {
    this.timeout(5000);
    db.documents.removeAll({collection: '/removeAll/collection'})
      .result(function(result) {
        return db.documents.probe('/removeAll/collection/doc' + 1 + '.txt').result();
      })
      .then(function(document) {
        document.exists.should.eql(false);
        return db.documents.probe('/removeAll/collection/doc' + 2 + '.txt').result();
      })
      .then(function(document) {
        document.exists.should.eql(false);
        done();
      })
      .catch(done);
  });
  it('should remove the directory', function(done) {
    this.timeout(5000);
    db.documents.removeAll({directory: '/removeAll/directory'}).
      result(function(result) {
        return db.documents.probe('/removeAll/directory/doc' + 1 + '.txt').result();
      })
      .then(function(document) {
        document.exists.should.eql(false);
        return db.documents.probe('/removeAll/directory/doc' + 2 + '.txt').result();
      })
      .then(function(document) {
        document.exists.should.eql(false);
        done();
      })
      .catch(done);
  });
/*
  it('should remove all', function(done){
    this.timeout(15000);
    restAdminDB.documents.removeAll({all:true})
    .result(function(result) {
      return db.documents.probe('/removeAll/all/doc'+1+'.txt').result();
      })
    .then(function(document) {
      document.exists.should.eql(false);
      return db.documents.probe('/removeAll/all/doc'+2+'.txt').result();
      })
    .then(function(document) {
      document.exists.should.eql(false);
      done();
      })
    .catch(done);
  });
 */
});

