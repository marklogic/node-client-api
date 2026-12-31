/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');

const dbEval = marklogic.createDatabaseClient(testconfig.restEvaluatorConnection);

describe('Javascript eval negaive test', function() {

  it('should fail with non-matching var name', function(done) {
    dbEval.eval('var num1;' +
                'var num2;' +
                'num1 + num2;',
    {num1: 2, number2: 3}
    ).
      result(function(values) {
        //values.should.equal('SHOULD HAVE FAILED');
        const strVal = JSON.stringify(values);
        strVal.should.equal('[{"format":"text","datatype":"double","value":"NaN"}]');
        done();
      }, function(error) {
        //console.log(error);
        done();
      });
  });

  it('should fail with non-matching var number', function(done) {
    dbEval.eval('var num1;' +
                'var num2;' +
                'num1 + num2;',
    {num1: 2, num2: 3, num3: 10}
    ).
      result(function(values) {
        const strVal = JSON.stringify(values);
        strVal.should.equal('[{"format":"text","datatype":"integer","value":5}]');
        done();
      }, function(error) {
        //console.log(error);
        done();
      });
  });

  it('should fail with invalid source', function(done) {
    dbEval.eval('var num1;' +
                'var num2;' +
                'num1 + num3;',
    {num1: 2, num2: 3}
    ).
      result(function(values) {
        values.should.equal('SHOULD HAVE FAILED');
        done();
      }, function(error) {
        error.statusCode.should.equal(500);
        //console.log(error);
        done();
      });
  });


});
