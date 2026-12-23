/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/
const should = require('should');

const fs     = require('fs');
const stream = require('stream');
const util   = require('util');

const concatStream = require('concat-stream');
const valcheck     = require('core-util-is');
const testconfig = require('../etc/test-config-qa.js');

const marklogic = require('../');
const q = marklogic.queryBuilder;

const dbReader = marklogic.createDatabaseClient(testconfig.restReaderConnection);
const dbWriter = marklogic.createDatabaseClient(testconfig.restWriterConnection);
const dbAdmin = marklogic.createDatabaseClient(testconfig.restAdminConnection);


describe('Binary documents test', function () {
    const binaryPath = __dirname + '/data/somePdfFile.pdf';
    let binaryValue = null;

    const uri = '/test/write/somePdfFile.pdf';

    before(async function () {
        binaryValue = await new Promise((resolve, reject) => {
            const readStream = fs.createReadStream(binaryPath);
            const collector = concatStream({ encoding: 'buffer' }, function (value) {
                resolve(value);
            });
            readStream.on('error', reject);
            collector.on('error', reject);
            readStream.pipe(collector);
        });
    });

    it('should write, read, read metadata, verify and delete the binary pdf content', async function () {

        const readableBinary = new ValueStream(binaryValue);
        try {
            const writeResponse = await dbWriter.documents.write({
                uri: uri,
                contentType: 'application/pdf',
                quality: 25,
                properties: { prop1: 'foo' },
                content: readableBinary
            }).result();
            if (writeResponse === null || writeResponse === undefined ||
                !Array.isArray(writeResponse.documents)) {
                throw new Error('document write returned no document results');
            }
            writeResponse.should.have.property('documents');

            const docReadResp = await dbReader.documents.read(uri).result();
            const readDocument = Array.isArray(docReadResp) ? docReadResp[0] : null;
            if (readDocument === null || readDocument === undefined ||
                readDocument.content === null || readDocument.content === undefined ||
                binaryValue === null) {
                throw new Error('document read returned no binary content');
            }
            readDocument.contentType.should.equal('application/pdf');
            readDocument.content.length.should.equal(binaryValue.length);
            Buffer.compare(binaryValue, readDocument.content).should.equal(0);

            const docReadRespMeta = await dbReader.documents.read(
                { uris: uri, categories: ['metadata'] }
            ).result();
            const metadataDocument = Array.isArray(docReadRespMeta) ? docReadRespMeta[0] : null;
            if (metadataDocument === null || metadataDocument === undefined ||
                metadataDocument.properties === null || metadataDocument.properties === undefined) {
                throw new Error('document read returned no metadata');
            }
            metadataDocument.quality.should.equal(25);
            metadataDocument.properties.prop1.should.equal('foo');

            // original test deleted all documents. This one just deletes the one we wrote.
            await dbAdmin.documents.remove(uri).result();

        } catch (error) {
            console.error(error);
            throw error;
        }
    });
});

function ValueStream(value) {
    stream.Readable.call(this);
    this.value    = value;
}
util.inherits(ValueStream, stream.Readable);
ValueStream.prototype._read = function () {
    this.push(this.value);
    this.push(null);
};
