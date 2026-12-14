const config = require('expo/metro-config').getDefaultConfig(__dirname)
config.watchFolders.push(require('path').resolve(__dirname, '../src'))
module.exports = config
