const path = require("path");
const CopyPlugin = require("copy-webpack-plugin");
const srcDir = path.join(__dirname, "..", "src");

module.exports = {
	entry: {
		newtab: path.join(srcDir, "newtab/newtab.tsx"),
		mini: path.join(srcDir, "mini/mini.tsx"), // popup and side panel
		background: path.join(srcDir, "background.ts"),
		embed: path.join(srcDir, "embed/embed.ts"), // inline Tabme (Alt+I), injected into web pages
		offscreen: path.join(srcDir, "offscreen/offscreen.ts"), // parses pages for element watches (background)
	},
	output: {
		path: path.join(__dirname, "../dist/js"),
		filename: "[name].js",
	},
	optimization: {
		splitChunks: {
			name: "vendor",
			// the background service worker, the injected embed script and the offscreen page load alone,
			// so they must not depend on vendor.js
			chunks: (chunk) => !["background", "embed", "offscreen"].includes(chunk.name),
		},
	},
	module: {
		rules: [
			{
				test: /\.tsx?$/,
				use: "ts-loader",
				exclude: /node_modules/,
			},
		],
	},
	resolve: {
		// modules: [
		//     path.join(__dirname, "./node_modules"),
		//     path.join(__dirname, "./"),
		// ],
		extensions: [".ts", ".tsx", ".js"],
	},
	plugins: [
		new CopyPlugin({
			patterns: [
				{from: ".", to: "../", context: "public"},
				// Open Sans font (SIL Open Font License), bundled so it works offline
				{
					from: "open-sans-latin-{400,500,600,700}-normal.woff2",
					to: "../fonts/",
					context: "node_modules/@fontsource/open-sans/files",
				},
				{from: "node_modules/@fontsource/open-sans/LICENSE", to: "../fonts/OpenSans-LICENSE.txt"},
			],
			options: {},
		}),
	],
};
