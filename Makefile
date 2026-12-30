# --- BEGIN_HEADER ---
#
# Makefile - dual licensed source code file
# Copyright (C) 2025 - 2026  SCIENCE HPC Center at UCPH
#
# This file is part of MiGrid-UX.
#
# MiGrid-UX is free software: you can redistribute it and/or modify it under
# the terms of either
# the MIT License (LICENSES/LICENSE.MIT or https://opensource.org/licenses/MIT)
# OR
# the GNU General Public License version 2 (LICENSES/LICENSE.GPLv2 or
# https://opensource.org/license/gpl-2.0) or any later version
# at your option. The MiGrid-UX files may NOT be copied, modified, or
# distributed except according to those terms.
#
# --- END_HEADER ---

.PHONY: info
info:
	@echo "Welcome to MiGrid UX"
	@echo
	@echo "The following should help you get started:"
	@echo
	@echo "'make test'      - run the test suite"
	@echo "'make local'	- run the local development setup"
	@echo "                   accessible at http://localhost:8880/"

LOCAL_PYTHON_BIN = './envhelp/lpython'
NPM_BIN = './envhelp/npm'
NVM_VERSION = '0.40.5'

.PHONY: build
build: development
	@$(LOCAL_PYTHON_BIN) -m build -q

.PHONY: bump-release
bump-release:
	$(eval VERSION = $(shell ./envhelp/lpython ./envhelp/scripts/dist_version.py $(BUMP)))
	@if [ -z "$(VERSION)" ]; then exit 1; fi
	git add .
	git commit -m "Release $(VERSION)"

.PHONY: clean
clean: distclean
	@rm -f ./envhelp/local.depends
	@rm -f ./envhelp/dev-requirements.depends
	@rm -f ./envhelp/test-requirements.depends
	@rm -rf ./envhelp/venv
	@rm -rf ./envhelp/nvm
	@rm -rf ./envhelp/output
	@rm -rf ./envhelp/staging
	@rm -rf ./public/build
	@rm -rf ./node_modules
	@rm -rf ./coverage
	@rm -rf ./migux.egg-info

.PHONY: coverage
coverage:
	$(NPM_BIN) run coverage
	@echo "coverage report written to ./coverage"

.PHONY: docs
docs: ./envhelp/docs.depends
	./envhelp/venv/bin/sphinx-build -b html ./docs ./docs/_build/html
	@echo "docs written to ./docs/_build/html"

.PHONY: major
major:
	BUMP=major make bump-release
	make dist

.PHONY: minor
minor:
	BUMP=minor make bump-release
	make dist

.PHONY: patch
patch:
	BUMP=patch make bump-release
	make dist

.PHONY: dist
dist: ./envhelp/local.depends build

.PHONY: distclean
distclean:
	@rm -rf ./dist

.PHONY: test
test: ./envhelp/local.depends ./envhelp/test-requirements.depends
	$(NPM_BIN) test

.PHONY: build-css
build-css: ./envhelp/local.depends
	@mkdir -p ./public/build
	@echo "building main stylesheets"
	@$(NPM_BIN) exec -- sass --quiet \
		./src/scss/reset.scss:./public/build/reset.css \
		./src/scss/main.scss:./public/build/main.css

.PHONY: build-apps-css
build-apps-css: ./envhelp/local.depends
	@echo "building apps stylesheets"
	@$(NPM_BIN) exec -- sass --quiet \
		./src/components:./public/components \
		./src/apps:./migux/public/apps/migux/

.PHONY: development
development: ./envhelp/local.depends build-css build-apps-css

./envhelp/docs.depends: ./envhelp/local.depends
	@echo "installing docs dependencies"
	@./envhelp/venv/bin/pip install -q -r docs/requirements.txt
	@touch ./envhelp/docs.depends

./envhelp/local.depends: ./envhelp/venv/pyvenv.cfg ./envhelp/nvm/nvm.sh
	@echo "installing development dependencies"
	@./envhelp/venv/bin/pip install -q -r requirements/local-requirements.txt
	@make ./node_modules/
	@touch ./envhelp/local.depends

./envhelp/dev-requirements.depends:
	@echo "installing development dependencies"
	@./envhelp/venv/bin/pip install -q -r requirements/dev-requirements.txt
	@touch ./envhelp/dev-requirements.depends

./envhelp/test-requirements.depends:
	@echo "installing test dependencies"
	@./envhelp/venv/bin/pip install -q -r requirements/test-requirements.txt
	@touch ./envhelp/test-requirements.depends

./envhelp/venv/pyvenv.cfg:
	@echo "provisioning environment"
	python3 -m venv ./envhelp/venv

./envhelp/nvm/nvm.sh: ./envhelp/venv/pyvenv.cfg
	@$(LOCAL_PYTHON_BIN) ./envhelp/scripts/provision_npm.py $(NVM_VERSION)

./node_modules/:
	@echo "installing npm packages"
	@$(NPM_BIN) install

.PHONY: fmt
fmt: ./envhelp/local.depends
	make fmt-js
	make fmt-py

.PHONY: fmt-js
fmt-js:
	$(NPM_BIN) run fmt

.PHONY: fmt-py
fmt-py: ./envhelp/dev-requirements.depends
	@$(LOCAL_PYTHON_BIN) -m black .
	@$(LOCAL_PYTHON_BIN) -m isort .

.PHONY: lint
lint: ./envhelp/local.depends
	make lint-js
	make lint-py

.PHONY: lint-js
lint-js: ./envhelp/local.depends
	$(NPM_BIN) run lint

.PHONY: lint-py
lint-py: ./envhelp/local.depends ./envhelp/dev-requirements.depends
	@$(LOCAL_PYTHON_BIN) -m black . --check
	@$(LOCAL_PYTHON_BIN) -m isort . --check-only
	@$(LOCAL_PYTHON_BIN) -m pylint `find ./migux ./devserver -name '*.py'` --disable=R0914

.PHONY: local__bail
local__bail:
	@echo "The GNU parallel utility was not detected therefore this"
	@echo "combination target cannot proceed. You can either install"
	@echo "the tool and retry, or run each of the following:"
	@echo "  make local-frontend"
	@echo "  make local-backend"
	@echo
	@echo "The result will be accessible at http://localhost:8880"
	@echo
	@exit 1

.PHONY: local
local: development
	@echo
	@which parallel 1>/dev/null || make local__bail
	@echo "Proceeding to start local frontend, dev backend and watching"
	@echo "the CSS source files for change."
	@echo
	@echo "The result will be accessible at http://localhost:8880"
	@parallel -u make ::: local-frontend local-backend watch-css

.PHONY: local-backend
local-backend: ./envhelp/local.depends
	@$(LOCAL_PYTHON_BIN) -m flask --app ./devserver/devserver.py run --port 8881

.PHONY: local-frontend
local-frontend: ./envhelp/local.depends
	@$(LOCAL_PYTHON_BIN) ./envhelp/scripts/serve_http.py

.PHONY: watch-css
watch-css: ./envhelp/local.depends
	@$(NPM_BIN) exec -- sass --watch \
		./src/scss/reset.scss:./public/build/reset.css \
		./src/scss/main.scss:./public/build/main.css \
		./src/components:./public/components \
		./src/apps/peers.scss:./migux/public/apps/migux/peers.css \
		./src/apps/admin.scss:./migux/public/apps/migux/admin.css

.PHONY: fragments-admin
fragments-admin:
	curl 'http://localhost:8881/api/admin/users/table?offset=0&limit=10' > ./test/fixtures/admin/fragment_users_table_limit_10_offset_0.html
	curl 'http://localhost:8881/api/admin/users/table?offset=10&limit=10' > ./test/fixtures/admin/fragment_users_table_limit_10_offset_10.html
	curl 'http://localhost:8881/api/admin/users/table?offset=20&limit=10' > ./test/fixtures/admin/fragment_users_table_limit_10_offset_20.html
	curl 'http://localhost:8881/api/admin/users/table?offset=0&limit=25' > ./test/fixtures/admin/fragment_users_table_limit_25_offset_0.html
	curl 'http://localhost:8881/api/admin/users/table?offset=25&limit=25' > ./test/fixtures/admin/fragment_users_table_limit_25_offset_25.html
	curl 'http://localhost:8881/api/admin/accountreqs/table?state=requested' > ./test/fixtures/admin/fragment_accreq_table_requested.html
	curl 'http://localhost:8881/api/admin/accountreqs/table?state=pending' > ./test/fixtures/admin/fragment_accreq_table_pending.html
	curl 'http://localhost:8881/api/admin/accountreqs/table?state=accepted' > ./test/fixtures/admin/fragment_accreq_table_accepted.html
	curl 'http://localhost:8881/api/admin/accountreqs/table?state=invalid_peer_contact' > ./test/fixtures/admin/fragment_accreq_table_invalid_peer_contact.html
	curl 'http://localhost:8881/api/admin/users/popup?user_dn=%2FC%3DDK%2FST%3DNA%2FL%3DNA%2FO%3DAarhus+Universitet%2FOU%3DNA%2FCN%3DAnders+Andersen%2FemailAddress%3Daa%40au.dk' > ./test/fixtures/admin/fragment_user_popup.html
	curl 'http://localhost:8881/api/admin/accountreqs/popup?accreq_id=tmp11111111' > ./test/fixtures/admin/fragment_accreq_popup.html


.PHONY: watch-local
watch-local:
	find src migux devserver -regex '.*\.\(py\|js\|html\|json\|scss\|jinja\)$$' | entr -rs 'echo "$$(tput bold)Changed: $$0$$(tput sgr0)"; make local'
