const config = require('expo/metro-config').getDefaultConfig(__dirname)
config.watchFolders.push(require('path').resolve(__dirname, '../src'))
// Les modules partagés de ../src (mode Image : QR codes) trouvent leurs dépendances dans mobile/node_modules.
config.resolver.nodeModulesPaths = [require('path').resolve(__dirname, 'node_modules')]
module.exports = config
