const { getDefaultConfig } = require('expo/metro-config');
const { writeApiTarget } = require('./scripts/write-api-target');

writeApiTarget();

module.exports = getDefaultConfig(__dirname);
