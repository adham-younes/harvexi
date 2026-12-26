#!/bin/sh
set -eu
NODE_PATH="$PWD/local/node_modules" local/node_modules/.bin/esbuild local/main.jsx --define:process.env.NEXT_PUBLIC_HARVEXI_ARCHIVE=0 --bundle --minify --outfile=preview/app.js --define:process.env.NODE_ENV='"production"' --legal-comments=external
