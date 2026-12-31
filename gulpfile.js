/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const path   = require('path');
const gulp   = require('gulp');
const eslint = require('gulp-eslint-new');
const mocha  = require('gulp-mocha');

const { parallel, series } = gulp;

const marklogic = require('./');
const proxy = require('./lib/proxy-generator.js');
const testproxy = require('./test-basic-proxy/testGenerator.js');
const testconfig = require('./etc/test-config.js');
const basicloader = require('./lib/basic-loader.js');
const streamToArray = require("stream-to-array");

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

function lint() {
  const source = gulp.src(['lib/*.js', 'test-basic/*.js', 'test-complete/*.js']);
  if (source === null || source === undefined || typeof source.pipe !== 'function') {
    throw new TypeError('gulp.src did not return a readable stream for lint');
  }

  const lintStream = source.pipe(eslint({ overrideConfigFile: 'eslint.config.js' }));
  if (lintStream === null || lintStream === undefined || typeof lintStream.pipe !== 'function') {
    throw new TypeError('ESLint did not return a stream');
  }

  const formattedStream = lintStream.pipe(eslint.format());
  if (formattedStream === null || formattedStream === undefined ||
      typeof formattedStream.pipe !== 'function') {
    throw new TypeError('ESLint formatter did not return a stream');
  }

  const result = formattedStream.pipe(eslint.failAfterError());
  if (result === null || result === undefined) {
    throw new TypeError('ESLint failAfterError did not return a stream');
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
      }), 'basic test runner');
}

let testModulesClient = null;
function getTestModulesClient() {
  if (testModulesClient === null) {
    const evaluatorConnection = testconfig.restEvaluatorConnection;
    if (evaluatorConnection == null) {
      throw new Error('test evaluator connection is not configured');
    }
    const connectionParams = {
      host:     evaluatorConnection.host,
      port:     evaluatorConnection.port,
      user:     evaluatorConnection.user,
      password: evaluatorConnection.password,
      authType: evaluatorConnection.authType,
      database: 'unittest-nodeapi-modules'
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

function loadProxyTestInspector(callback) {
  const testdir    = path.resolve('test-basic-proxy');
  const modulesdir = path.resolve(testdir, 'ml-modules');
  const filePath           = path.resolve(modulesdir, 'testInspector.sjs');
  const databaseClient     = getTestModulesClient();
  const documentDescriptor = {
    uri:         '/dbf/test/testInspector.sjs',
    contentType: 'application/vnd.marklogic-javascript',
    permissions: getTestDocumentPermissions()
  };
  basicloader.loadFile(callback, {
    filePath:           filePath,
    databaseClient:     databaseClient,
    documentDescriptor: documentDescriptor
  });
}

function updateMjsFiles(callback){
  const testlib = require("./etc/test-lib");
  let serverConfiguration = {};
  testlib.findServerConfigurationPromise(serverConfiguration)
      .then(async () => {
        if (serverConfiguration.serverVersion < 12) {
          return;
        }

        const query = marklogic.queryBuilder.where(
            marklogic.ctsQueryBuilder.cts.directoryQuery('/dbf/test/', 'infinity'));
        const uris = await new Promise((resolve, reject) => {
          streamToArray(getTestModulesClient().documents.queryAll(query), (error, values) => {
            if (error) {
              reject(error);
            } else if (!Array.isArray(values)) {
              reject(new Error('queryAll returned an invalid URI list'));
            } else {
              resolve(values);
            }
          });
        });

        const moduleUris = uris
          .filter(uri => uri !== null && uri !== undefined && uri.toString().endsWith('.mjs'))
          .map(uri => uri.toString());

        await Promise.all(moduleUris.map(async uri => {
          const documents = await getTestModulesClient().documents.read(uri).result();
          if (!Array.isArray(documents) || documents[0] == null ||
              typeof documents[0].content !== 'string') {
            throw new Error('unable to read MJS test module: ' + uri);
          }

          const lines = documents[0].content.split('\n');
          let i = lines.length - 1;
          while (i >= 0 && lines[i] === '') {
            i--;
          }
          if (i < 0) {
            throw new Error('MJS test module is empty: ' + uri);
          }

          lines[i] = 'export default ' + lines[i];
          await getTestModulesClient().documents.write({
            uri: uri,
            content: lines.join('\n')
          }).result();
        }));
      })
      .then(() => callback(), callback);
}

function loadProxyTestData(callback) {
  const testdir = path.resolve('test-basic-proxy');
  const filePath           = path.resolve(testdir, 'testdef.json');
  const databaseClient     = marklogic.createDatabaseClient(testconfig.restWriterConnection);
  const documentDescriptor = {
    uri:         '/dbf/test.json',
    contentType: 'application/json'
  };
  basicloader.loadFile(callback, {
    filePath:           filePath,
    databaseClient:     databaseClient,
    documentDescriptor: documentDescriptor
  });
}

function loadProxyTestCases() {
  const databaseClient   = getTestModulesClient();
  const documentMetadata = {
    collections: ['/dbf/test/cases'],
    permissions: getTestDocumentPermissions()
  };
  const uriPrefix     = '/dbf/test/';
  const uriStartDepth = 4;
  const source = gulp.src([
    'test-basic-proxy/ml-modules/*/*/service.json',
    'test-basic-proxy/ml-modules/*/*/*.api',
    'test-basic-proxy/ml-modules/*/*/*.sjs',
    'test-basic-proxy/ml-modules/*/*/*.mjs',
    'test-basic-proxy/ml-modules/*/*/*.xqy'
        ]);
  return pipeStream(source, basicloader.loadFileStream({
        databaseClient:   databaseClient,
        documentMetadata: documentMetadata,
        uriPrefix:        uriPrefix,
        uriStartDepth:    uriStartDepth
        }), 'proxy test case loader');
}
function positiveProxyTests() {
  const source = gulp.src('test-basic-proxy/ml-modules/positive/*');
  const generated = pipeStream(source, proxy.generate(), 'positive proxy generator');
  return pipeStream(generated, gulp.dest('test-basic-proxy/lib/positive/'),
      'positive proxy destination');
}
function negativeProxyTests() {
  const source = gulp.src('test-basic-proxy/ml-modules/negative/*');
  const generated = pipeStream(source, proxy.generate(), 'negative proxy generator');
  return pipeStream(generated, gulp.dest('test-basic-proxy/lib/negative/'),
      'negative proxy destination');
}
function generatedProxyTests() {
  const source = gulp.src('test-basic-proxy/ml-modules/generated/*');
  const generated = pipeStream(source, testproxy.generate(), 'generated proxy generator');
  return pipeStream(generated, gulp.dest('test-basic-proxy/lib/generated/'),
      'generated proxy destination');
}
function runProxyTests() {
  const source = gulp.src(['test-basic-proxy/lib/*/*Test.js']);
  return pipeStream(source, mocha({
        reporter: 'spec',
        globals: {
          should: require('chai')
        }
      }), 'proxy test runner');
}

exports.lint = lint;
exports.loadProxyTests     = series(parallel(loadProxyTestInspector, loadProxyTestData, loadProxyTestCases), updateMjsFiles);
exports.generateProxyTests = parallel(positiveProxyTests, negativeProxyTests, generatedProxyTests);
exports.runProxyTests = runProxyTests;
exports.setupProxyTests = series(
    parallel(loadProxyTestInspector, loadProxyTestData, loadProxyTestCases,),
    parallel(positiveProxyTests, negativeProxyTests, generatedProxyTests), updateMjsFiles);
exports.proxyTests = series(
    parallel(loadProxyTestInspector, loadProxyTestData, loadProxyTestCases),
    parallel(positiveProxyTests, negativeProxyTests, generatedProxyTests), updateMjsFiles,
    runProxyTests);
exports.test = test;
exports.default = lint;
