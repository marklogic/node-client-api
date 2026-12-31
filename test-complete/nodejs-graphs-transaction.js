/*
* Copyright (c) 2015-2025 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');
const fs = require('fs');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');
const db = marklogic.createDatabaseClient(testconfig.restWriterConnection);

describe('Graphs transaction combo test', function() {
  const graphUri   = 'marklogic.com/tx/people';
  const graphPath  = __dirname + '/data/people3.ttl';
  const graphPath2 = __dirname + '/data/people4.ttl';

  let tid = 0;
  let tid2 = 0;

  it('should do sparql transaction combo', function(done) {
    db.transactions.open({transactionName: 'sparqlTransaction', timeLimit: 30})
      .result(function(response) {
        //console.log('Opening transaction 1');
        //console.log(JSON.stringify(response, null, 2));
        tid = response.txid;
        return db.graphs.write({
          txid: tid,
          uri: graphUri,
          contentType: 'text/turtle',
          data: fs.createReadStream(graphPath),
          permissions: [
            {'role-name': 'app-user',    capabilities: ['read']},
            {'role-name': 'app-builder', capabilities: ['read', 'update']}
          ]
        }).result();
      })
      .then(function(response) {
        //console.log('Write graph with transaction 1');
        //console.log(JSON.stringify(response, null, 2));
        response.graph.should.equal('marklogic.com/tx/people');
        return db.graphs.read({
          uri: graphUri,
          contentType: 'application/json',
          txid: tid,
          category: 'content'
        }).result();
      })
      .then(function(response) {
        //console.log('Read graph content transaction 1');
        //console.log(JSON.stringify(response, null, 2));
        response.should.have.property('http://people.org/person1');
        return db.graphs.read({
          uri: graphUri,
          contentType: 'application/json',
          txid: tid,
          category: 'metadata'
        }).result();
      })
      .then(function(response) {
        //console.log('Read graph metadata transaction 1');
        //console.log(JSON.stringify(response, null, 2));
        let permissionsFound = 0;
        response.permissions.forEach(function(permission) {
          switch (permission['role-name']) {
          case 'app-user':
            permissionsFound++;
            permission.capabilities.length.should.equal(1);
            permission.capabilities[0].should.equal('read');
            break;
          case 'app-builder':
            permissionsFound++;
            permission.capabilities.length.should.equal(2);
            permission.capabilities.should.containEql('read');
            permission.capabilities.should.containEql('update');
            break;
          }
        });
        permissionsFound.should.equal(2);
        return db.graphs.probe({uri: graphUri, txid: tid}).result();
      })
      .then(function(response) {
        //console.log('Probe graph transaction 1');
        //console.log(JSON.stringify(response, null, 2));
        response.exists.should.equal(true);
        response.graph.should.equal('marklogic.com/tx/people');
        return db.graphs.list({txid: tid}).result();
      })
      .then(function(response) {
        //console.log('List graph transaction 1');
        //console.log(JSON.stringify(response, null, 2));
        response.should.containEql('marklogic.com/tx/people');
        return db.graphs.merge({
          txid: tid,
          uri: graphUri,
          contentType: 'text/turtle',
          data: fs.createReadStream(graphPath2),
          permissions: [
            {'role-name': 'app-user',    capabilities: ['read']},
            {'role-name': 'app-builder', capabilities: ['read', 'update']}
          ]
        }).result();
      })
      .then(function(response) {
        //console.log('Merge graph transaction 1');
        //console.log(JSON.stringify(response, null, 2));
        response.graph.should.equal('marklogic.com/tx/people');
        return db.graphs.read({uri: graphUri, contentType: 'application/json', txid: tid}).result();
      })
      .then(function(response) {
        //console.log('Read merged graph transaction 1');
        //console.log(JSON.stringify(response, null, 2));
        response.should.have.property('http://people.org/person9');
        response.should.have.property('http://people.org/person12');
        return db.transactions.rollback(tid).result();
      })
      .then(function(response) {
        //console.log('Rollback transaction 1');
        //console.log(JSON.stringify(response, null, 2));
        response.finished.should.equal('rollback');
        return db.transactions.open({transactionName: 'sparqlTransaction2', timeLimit: 60}).result();
      })
      .then(function(response) {
        //console.log('Opening transaction 2');
        //console.log(JSON.stringify(response, null, 2));
        tid2 = response.txid;
        return db.graphs.write({
          txid: tid2,
          uri: graphUri,
          contentType: 'text/turtle',
          data: fs.createReadStream(graphPath),
          permissions: [
            {'role-name': 'app-user',    capabilities: ['read']},
            {'role-name': 'app-builder', capabilities: ['read', 'update']}
          ]
        }).result();
      })
      .then(function(response) {
        //console.log('Write graph transaction 2');
        //console.log(JSON.stringify(response, null, 2));
        response.graph.should.equal('marklogic.com/tx/people');
        return db.graphs.read({uri: graphUri, contentType: 'application/json', txid: tid2}).result();
      })
      .then(function(response) {
        //console.log('Read graph content transaction 2');
        //console.log(JSON.stringify(response, null, 2));
        response.should.have.property('http://people.org/person1');
        response.should.have.property('http://people.org/person2');
        return db.graphs.read({uri: graphUri, contentType: 'application/json', txid: tid2, category: 'permissions'}).result();
      })
      .then(function(response) {
        //console.log('Read graph permissions transaction 2');
        //console.log(JSON.stringify(response, null, 2));
        let permissionsFound = 0;
        response.permissions.forEach(function(permission) {
          switch (permission['role-name']) {
          case 'app-user':
            permissionsFound++;
            permission.capabilities.length.should.equal(1);
            permission.capabilities[0].should.equal('read');
            break;
          case 'app-builder':
            permissionsFound++;
            permission.capabilities.length.should.equal(2);
            permission.capabilities.should.containEql('read');
            permission.capabilities.should.containEql('update');
            break;
          }
        });
        permissionsFound.should.equal(2);
        return db.transactions.commit(tid2).result();
      })
      .then(function(response) {
        //console.log('Commit graph transaction 2');
        //console.log(JSON.stringify(response, null, 2));
        response.finished.should.equal('commit');
        return db.graphs.read({uri: graphUri, contentType: 'application/json'}).result();
      })
      .then(function(response) {
        //console.log('Read commited graph');
        //console.log(JSON.stringify(response, null, 2));
        response.should.have.property('http://people.org/person1');
        response.should.have.property('http://people.org/person2');
        return db.graphs.probe(graphUri).result();
      })
      .then(function(response) {
        //console.log('Probe commited graph');
        //console.log(JSON.stringify(response, null, 2));
        response.exists.should.equal(true);
        response.graph.should.equal('marklogic.com/tx/people');
        return db.graphs.remove(graphUri).result();
      })
      .then(function(response) {
        //response.removed.should.equal(true);
        //console.log(JSON.stringify(response, null, 2));
        response.graph.should.equal('marklogic.com/tx/people');
        done();
      }, done);
    /*.catch(function(error) {
      console.log(error);
      done();
    }, done);*/
  });
});

