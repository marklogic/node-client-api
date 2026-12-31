/*
* Copyright (c) 2015-2025 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');
const fs = require('fs');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');
const p = marklogic.patchBuilder;

const db = marklogic.createDatabaseClient(testconfig.restReaderConnection);
const dbWriter = marklogic.createDatabaseClient(testconfig.restWriterConnection);
const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);

describe('Config patch negative test', function() {

  const replaceModule = 'objectify.xqy';
  const replacePath = __dirname + '/data/objectify.xqy';
  const replaceModuleInvalid = 'objectifyInvalid.xqy';

  it('should fail to write replacement library with reader user', function(done) {
    this.timeout(10000);
    db.config.patch.replace.write(
      replaceModule,
      [{'role-name': 'app-user', capabilities: ['execute']}],
      fs.createReadStream(replacePath)).
      result(function(response) {
        response.should.equal('SHOULD HAVE FAILED');
        done();
      }, function(error) {
        //console.log(error);
        error.statusCode.should.equal(403);
        done();
      });
  });

  it('should fail to read the invalid replacement library', function(done) {
    dbAdmin.config.patch.replace.read(replaceModuleInvalid).
      result(function(source) {
        response.should.equal('SHOULD HAVE FAILED');
        done();
      }, function(error) {
        //console.log(error);
        error.statusCode.should.equal(404);
        done();
      });
  });

  /*it('should fail to remove the invalid custom query', function(done){
    dbAdmin.config.patch.replace.remove(replacehModuleInvalid).
    result(function(response) {
      //response.should.equal('SHOULD HAVE FAILED');
      done();
    }, function(error) {
      console.log(error);
      done();
    });
  });*/

  it('should write document for test', function(done) {
    dbWriter.documents.write({
      uri: '/test/config/patch/replace/negative/patchReplaceNegative1.json',
      collections: ['patchReplaceCollection'],
      contentType: 'application/json',
      content: {
        title: 'this is patch replace'
      }
    }).
      result(function(response) {
        //console.log(response);
        done();
      }, done);
  });

  it('should fail to apply the invalid replacement patch', function(done) {
    dbWriter.documents.patch('/test/config/patch/replace/negative/patchReplaceNegative1.json',
      p.library(replaceModuleInvalid),
      p.replace('/title', p.apply('value', {patchKey: 'patch is modified'}))
    ).
      result(function(response) {
        //console.log(response);
        response.should.equal('SHOULD HAVE FAILED');
        done();
      }, function(error) {
        //console.log(error);
        error.statusCode.should.equal(400);
        done();
      });
  });

  it('should remove the document', function(done) {
    dbAdmin.documents.removeAll({collection: 'patchReplaceCollection'}).
      result(function(response) {
        done();
      }, done);
  });

});
