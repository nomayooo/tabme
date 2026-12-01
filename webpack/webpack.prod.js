const merge = require('webpack-merge');
const common = require('./webpack.common.js');

module.exports = merge(common, {
    mode: 'production',
    // the extension is loaded from disk, bundle size warnings don't apply
    performance: { hints: false }
});