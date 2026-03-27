const path = require("path");
const HtmlWebpackPlugin = require("html-webpack-plugin");

module.exports = (env, argv) => {
    const isProduction = argv.mode === "production";

    return {
        target: "web",
        entry: path.resolve(__dirname, "widget/index.tsx"),
        output: {
            // Build into /public so Next.js can serve the widget at /typeahead-widget.js
            path: path.resolve(__dirname, "public/assets/js"),
            filename: "typeahead-widget.js",

            // Expose a global TypeaheadSearch for script tag usage
            library: { name: "TypeaheadSearch", type: "umd", export: "default" },
            globalObject: "this",

            // Do not wipe /public when rebuilding
            clean: false
        },
        resolve: {
            extensions: [".ts", ".tsx", ".js"]
        },
        module: {
            rules: [
                {
                    test: /\.tsx?$/,
                    exclude: /node_modules/,
                    use: {
                        loader: "ts-loader",
                        options: {
                            configFile: path.resolve(__dirname, "tsconfig.widget.json"),
                            transpileOnly: true
                        }
                    }
                }
            ]
        },
        devtool: isProduction ? "source-map" : "eval-source-map",
        plugins: [
            ...(isProduction
                ? []
                : [
                    new HtmlWebpackPlugin({
                        title: "Typeahead Widget Dev",
                        templateContent: ({ htmlWebpackPlugin }) => `
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${htmlWebpackPlugin.options.title}</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
  </head>
  <body>
    <div id="typeahead-mount"></div>
    <script>
      // Mount after the bundle is loaded (auto-injected by HtmlWebpackPlugin)
      window.addEventListener('load', () => {
        TypeaheadSearch.mount({
          element: document.getElementById('typeahead-mount'),
          // In dev, /api calls are proxied to Next.js on :3000, so no apiBaseUrl needed
        });
      });
    </script>
  </body>
</html>
              `
                    })
                ])
        ],
        devServer: {
            port: 8081,
            hot: true,
            static: {
                directory: path.resolve(__dirname, "public")
            },
            // Proxy API calls to Next.js while the widget dev page runs on :8081
            proxy: [
                {
                    context: ["/api"],
                    target: "http://localhost:3000",
                    changeOrigin: true
                }
            ]
        }
    };
};
