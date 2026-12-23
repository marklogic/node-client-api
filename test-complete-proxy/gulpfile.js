/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const path   = require('path');
const gulp   = require('gulp');
const mocha  = require('gulp-mocha');

const { parallel, series } = gulp;

const marklogic = require('../');
const proxy = require('../lib/proxy-generator.js');
const testconfig = require('../etc/test-config-qa.js');
const basicloader = require('../lib/basic-loader.js');

function pipeStream(source, transform, description) {
  if (source === null || source === undefined || typeof source.pipe !== 'function') {
    throw new TypeError(description + ' source is not a stream');
  }
  const result = source.pipe(transform);
  if (result === null || result === undefined || typeof result.pipe !== 'function') {
    throw new TypeError(description + ' did not return a stream');
  }
  return result;
}

function test() {
  const source = gulp.src(['test-basic/*.js']);
  return pipeStream(source, mocha({
        reporter: 'spec',
        globals: {
            should: require('should')
        }
      }), 'QA test runner');
}

let testModulesClient = null;
function getTestModulesClient() {
  if (testModulesClient === null) {
    if (typeof testconfig.testServerName !== 'string' || testconfig.testServerName.length === 0) {
      throw new Error('test server name is not configured');
    }
    const evaluatorConnection = testconfig.restEvaluatorConnection;
    if (evaluatorConnection == null) {
      throw new Error('test evaluator connection is not configured');
    }
    const modDBName = testconfig.testServerName + '-modules';
    const connectionParams = {
      host:     evaluatorConnection.host,
      port:     evaluatorConnection.port,
      user:     evaluatorConnection.user,
      password: evaluatorConnection.password,
      authType: evaluatorConnection.authType,
      database: modDBName
    };
    testModulesClient = marklogic.createDatabaseClient(connectionParams);
  }
  return testModulesClient;
}
function getTestDocumentPermissions() {
  return [
    {'role-name':'rest-reader', capabilities:['read', 'execute']},
    {'role-name':'rest-writer', capabilities:['update']}
  ];
}

function loadQAModules(callback) {
  const databaseClient   = getTestModulesClient();
  const documentMetadata = {
    collections: ['/qa/test/cases'],
    permissions: getTestDocumentPermissions()
  };
  const uriPrefix     = '/qa/test/';
  const uriStartDepth = 2;
  const source = gulp.src([
    '../test-complete-proxy/ml-modules/*/service.json',
    '../test-complete-proxy/ml-modules/*/*.api',
    '../test-complete-proxy/ml-modules/*/*.sjs',
    '../test-complete-proxy/ml-modules/*/*.mjs',
    '../test-complete-proxy/ml-modules/*/*.xqy'
        ]);
  return pipeStream(source, basicloader.loadFileStream({
        databaseClient:   databaseClient,
        documentMetadata: documentMetadata,
        uriPrefix:        uriPrefix,
        uriStartDepth:    uriStartDepth
        }), 'QA module loader');
}
function generateTestFnClasses() {
  const source = gulp.src('../test-complete-proxy/ml-modules/**/*');
  const generated = pipeStream(source, proxy.generate(), 'QA proxy generator');
  return pipeStream(generated, gulp.dest('../test-complete-proxy/lib/'),
      'QA proxy destination');
}

function copyClassesTotestComplete() {
  const source = gulp.src('./lib/*.js');
  return pipeStream(source, gulp.dest('./'), 'QA class copy');
}

exports.loadToModulesDB = loadQAModules;
exports.generateFnClasses = generateTestFnClasses;
exports.copyFnClasses = copyClassesTotestComplete;

exports.test = test;
exports.default = test;
