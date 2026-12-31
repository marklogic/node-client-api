/*
* Copyright (c) 2015-2025 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');
const fs = require('fs');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');
const q = marklogic.queryBuilder;

const dbWriter = marklogic.createDatabaseClient(testconfig.restWriterConnection);
const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('Config query test', function() {

  const dbModule = 'directoryConstraint.xqy';
  const fsPath = __dirname + '/data/directoryConstraint.xqy';

  it('should write the custom query', function(done) {
    this.timeout(10000);
    dbAdmin.config.query.custom.write(
      dbModule,
      [{'role-name': 'app-user', capabilities: ['execute']}],
      fs.createReadStream(fsPath)).
      result(function(response) {
        //console.log(response);
        response.path.should.equal('/marklogic/query/custom/directoryConstraint.xqy');
        done();
      }, done);
  });

  it('should read the custom query', function(done) {
    dbAdmin.config.query.custom.read(dbModule).
      result(function(source) {
        //(!valcheck.isNullOrUndefined(source)).should.equal(true);
        //console.log(source);
        source.should.containEql('declare function directoryConstraint');
        done();
      }, done);
  });

  it('should list the custom query', function(done) {
    dbAdmin.config.query.custom.list().
      result(function(response) {
        //console.log(response);
        response.should.have.property('assets');
        response.assets.length.should.be.greaterThan(0);
        response.assets[0].asset.should.equal('/ext/marklogic/query/custom/directoryConstraint.xqy');
        done();
      }, done);
  });

  it('should remove the custom query', function(done) {
    dbAdmin.config.query.custom.remove(dbModule).
      result(function(response) {
        //console.log(response);
        response.path.should.equal('/marklogic/query/custom/directoryConstraint.xqy');
        done();
      }, done);
  });

  it('should list 0 custom query', function(done) {
    dbAdmin.config.query.custom.list().
      result(function(response) {
        //console.log(response);
        response.assets.length.should.equal(0);
        done();
      }, done);
  });

  it('should write the custom query for test', function(done) {
    this.timeout(10000);
    dbAdmin.config.query.custom.write(
      dbModule,
      [{'role-name': 'app-user', capabilities: ['execute']}],
      fs.createReadStream(fsPath)).
      result(function(response) {
        done();
      }, done);
  });

  it('should write document for test', function(done) {
    dbWriter.documents.write({
      uri: '/test/custom/query/customQuery1.json',
      collections: ['customCollection'],
      contentType: 'application/json',
      content: {
        title: 'this is custom query'
      }
    }).
      result(function(response) {
        //console.log(response);
        done();
      }, done);
  });

  it('should use custom query in a query', function(done) {
    dbWriter.documents.query(
      q.where(
        q.parsedFrom('dirs:/test/custom/query/',
          q.parseBindings(
            q.parseFunction('directoryConstraint.xqy', q.bind('dirs'))
          )
        )
      )
    ).
      result(function(response) {
        //console.log(response);
        response[0].uri.should.equal('/test/custom/query/customQuery1.json');
        done();
      }, done);
  });

  it('should remove the custom query after the query test', function(done) {
    dbAdmin.config.query.custom.remove(dbModule).
      result(function(response) {
        done();
      }, done);
  });

  it('should remove the document', function(done) {
    dbAdmin.documents.removeAll({directory: '/test/custom/query/'}).
      result(function(response) {
        done();
      }, done);
  });

});
