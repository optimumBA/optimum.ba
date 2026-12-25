#!/bin/sh
set -eu
node spec/ensure-build.mjs
exec node --test --test-reporter=spec spec/spec.test.mjs
